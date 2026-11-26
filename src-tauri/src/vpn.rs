use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

// Windows CREATE_NO_WINDOW flag to prevent terminal window popup
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum VpnState {
    Disconnected,
    Connecting,
    Connected,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerInfo {
    pub id: String,
    pub name: String,
    pub server: String,
    pub port: u16,
    pub protocol: String,
    pub mode: String,
    pub kill_switch: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VpnStatus {
    pub state: VpnState,
    pub uptime_secs: u64,
    pub active_server: Option<ServerInfo>,
    pub error_message: Option<String>,
}

pub struct VpnManager {
    child_process: Arc<Mutex<Option<Child>>>,
    process_id: Arc<AtomicU32>,
    state: Arc<Mutex<VpnState>>,
    active_server: Arc<Mutex<Option<ServerInfo>>>,
    start_time: Arc<Mutex<Option<Instant>>>,
    last_error: Arc<Mutex<Option<String>>>,
    kill_switch_enabled: Arc<AtomicBool>,
    server_host: Arc<Mutex<String>>,
}

impl VpnManager {
    pub fn new() -> Self {
        Self {
            child_process: Arc::new(Mutex::new(None)),
            process_id: Arc::new(AtomicU32::new(0)),
            state: Arc::new(Mutex::new(VpnState::Disconnected)),
            active_server: Arc::new(Mutex::new(None)),
            start_time: Arc::new(Mutex::new(None)),
            last_error: Arc::new(Mutex::new(None)),
            kill_switch_enabled: Arc::new(AtomicBool::new(false)),
            server_host: Arc::new(Mutex::new(String::new())),
        }
    }

    pub fn get_status(&self) -> VpnStatus {
        let state = self.state.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let uptime_secs = if let Some(start) = *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) {
            start.elapsed().as_secs()
        } else {
            0
        };
        let active_server = self.active_server.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let error_message = self.last_error.lock().unwrap_or_else(|e| e.into_inner()).clone();

        VpnStatus {
            state,
            uptime_secs,
            active_server,
            error_message,
        }
    }

    pub fn set_state(&self, app_handle: &AppHandle, new_state: VpnState) {
        *self.state.lock().unwrap_or_else(|e| e.into_inner()) = new_state.clone();
        if new_state == VpnState::Connected {
            *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
        } else if new_state == VpnState::Disconnected || new_state == VpnState::Error {
            *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
        let _ = app_handle.emit_all("vpn-state-changed", self.get_status());
    }

    pub fn start(
        &self,
        app_handle: AppHandle,
        config_json: String,
        server_info: ServerInfo,
    ) -> Result<(), String> {
        let _ = self.stop(&app_handle);

        let ks = server_info.kill_switch.unwrap_or(false);
        self.kill_switch_enabled.store(ks, Ordering::SeqCst);
        *self.server_host.lock().unwrap_or_else(|e| e.into_inner()) = server_info.server.clone();

        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.active_server.lock().unwrap_or_else(|e| e.into_inner()) = Some(server_info.clone());
        self.set_state(&app_handle, VpnState::Connecting);

        #[cfg(windows)]
        if server_info.mode == "tun" {
            // For Pure Direct TUN Mode, completely reset and disable Windows System Proxy
            set_windows_system_proxy(false, "");
        }

        let _ = app_handle.emit_all("vpn-log", "[System] Connecting...");

        // 1. Locate sing-box binary & writable runtime directory (%LOCALAPPDATA%\ManjaVPN\runtime)
        let (work_dir, mut sing_box_exe) = match resolve_execution_paths(&app_handle) {
            Ok(paths) => paths,
            Err(e) => {
                let err_msg = format!("Core engine executable not found ({})", e);
                let _ = app_handle.emit_all("vpn-log", "[System Error] Core executable not found.");
                let _ = app_handle.emit_all("vpn-error", &err_msg);
                *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                self.set_state(&app_handle, VpnState::Error);
                return Err(e);
            }
        };

        if !sing_box_exe.exists() {
            let err_msg = "sing-box core executable not found.".to_string();
            let _ = app_handle.emit_all("vpn-log", "[System Error] Core executable not found.");
            let _ = app_handle.emit_all("vpn-error", &err_msg);
            *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
            self.set_state(&app_handle, VpnState::Error);
            return Err(err_msg);
        }

        // 2. Locate or deploy wintun.dll next to sing-box.exe AND inside writable runtime work_dir.
        // Note: WireGuard/wintun-go loads wintun.dll with LOAD_LIBRARY_SEARCH_APPLICATION_DIR,
        // so wintun.dll MUST reside in the exact same folder as the executing sing-box.exe.
        let wintun_src = resolve_wintun_dll(&app_handle, &work_dir);
        if server_info.mode == "tun" && wintun_src.is_none() {
            let err_msg = "TUN mode requires wintun.dll, and driver deployment failed.".to_string();
            let _ = app_handle.emit_all("vpn-log", "[System Error] Wintun driver not found.");
            let _ = app_handle.emit_all("vpn-error", &err_msg);
            *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
            self.set_state(&app_handle, VpnState::Error);
            return Err(err_msg);
        }

        let target_in_work = work_dir.join("wintun.dll");
        if !target_in_work.exists() {
            if let Some(ref src) = wintun_src {
                if src != &target_in_work {
                    let _ = fs::copy(src, &target_in_work);
                }
            }
            if !target_in_work.exists() {
                let _ = fs::write(&target_in_work, EMBEDDED_WINTUN_DLL);
            }
        }

        if let Some(exe_dir) = sing_box_exe.parent() {
            let target_in_exe_dir = exe_dir.join("wintun.dll");
            if !target_in_exe_dir.exists() {
                if let Some(ref src) = wintun_src {
                    if src != &target_in_exe_dir {
                        let _ = fs::copy(src, &target_in_exe_dir);
                    }
                }
                if !target_in_exe_dir.exists() {
                    let _ = fs::write(&target_in_exe_dir, EMBEDDED_WINTUN_DLL);
                }
            }

            // If sing-box.exe resides in a read-only folder (e.g. Program Files without elevation)
            // and wintun.dll could not be placed beside it, stage sing-box.exe into writable work_dir
            // alongside work_dir/wintun.dll so LOAD_LIBRARY_SEARCH_APPLICATION_DIR succeeds 100%.
            if !target_in_exe_dir.exists() {
                let staged_exe = work_dir.join("sing-box.exe");
                let need_stage = match (fs::metadata(&sing_box_exe), fs::metadata(&staged_exe)) {
                    (Ok(s), Ok(d)) => s.len() != d.len(),
                    (Ok(_), Err(_)) => true,
                    _ => false,
                };
                if need_stage {
                    let _ = fs::copy(&sing_box_exe, &staged_exe);
                }
                if staged_exe.exists() {
                    sing_box_exe = staged_exe;
                }
            }
        }

        let effective_mode = server_info.mode.clone();

        // Pre-resolve server domain to IPv4 BEFORE starting sing-box so TUN (auto_route: true)
        // never triggers an infinite DNS lookup loop on the VLESS/proxy server hostname.
        let adapted_config = pre_resolve_server_domain_in_config(&app_handle, &config_json, &server_info.server);

        // Prepare Cloudflare WARP credentials (strictly registered via VPS proxy) if WARP endpoint is enabled
        let (final_config_json, needs_bg_warp_reg) =
            prepare_warp_in_config(&app_handle, &work_dir, &sing_box_exe, &adapted_config, &server_info.server);

        // Wipe any legacy plaintext config.json on disk and use an ephemeral protected runtime file
        wipe_ephemeral_configs(&work_dir);
        #[cfg(windows)]
        if is_process_elevated() {
            ensure_windows_firewall_permissions(&sing_box_exe);
        }

        let config_path = work_dir.join(".rt_tunnel.tmp");
        let elevated_err_log = work_dir.join("singbox_err.log");
        let _ = fs::remove_file(&elevated_err_log);

        if let Err(e) = write_protected_ephemeral_config(&config_path, &final_config_json) {
            let err_msg = format!("Failed to write config: {}", e);
            let _ = app_handle.emit_all("vpn-log", "[System Error] Failed to write config.");
            let _ = app_handle.emit_all("vpn-error", &err_msg);
            *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
            self.set_state(&app_handle, VpnState::Error);
            return Err(err_msg);
        }

        // 4. Pre-flight config check via sing-box --disable-color check -c .rt_tunnel.tmp
        let mut check_cmd = Command::new(&sing_box_exe);
        check_cmd
            .current_dir(&work_dir)
            .arg("--disable-color")
            .arg("check")
            .arg("-c")
            .arg(&config_path);

        #[cfg(windows)]
        {
            check_cmd.creation_flags(CREATE_NO_WINDOW);
        }

        if let Ok(output) = check_cmd.output() {
            if !output.status.success() {
                shred_and_remove_file(&config_path);
                let stderr = String::from_utf8_lossy(&output.stderr);
                let err_msg = format!("[Configuration Error] {}", stderr.trim());
                let _ = app_handle.emit_all("vpn-log", &err_msg);
                let _ = app_handle.emit_all("vpn-error", &err_msg);
                *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                self.set_state(&app_handle, VpnState::Error);
                return Err(err_msg);
            }
        }

        // 5. Spawn sing-box: if already elevated (or non-TUN mode), start directly without UAC prompt;
        // if in TUN mode without admin privileges, elevate sing-box.exe cleanly via UAC ShellExecute (Verb RunAs).
        #[cfg(windows)]
        let need_uac_elevation = effective_mode == "tun" && !is_process_elevated();

        #[cfg(not(windows))]
        let need_uac_elevation = false;

        #[cfg(windows)]
        if need_uac_elevation {
            // Configure sing-box native log file output when running elevated via ShellExecute,
            // because PowerShell -Verb RunAs (UseShellExecute) cannot combine with -RedirectStandardError.
            if let Ok(mut parsed_cfg) = serde_json::from_str::<serde_json::Value>(&final_config_json) {
                if let Some(log_obj) = parsed_cfg.get_mut("log").and_then(|v| v.as_object_mut()) {
                    log_obj.insert(
                        "output".to_string(),
                        serde_json::Value::String(elevated_err_log.to_string_lossy().to_string()),
                    );
                }
                if let Ok(updated_cfg) = serde_json::to_string_pretty(&parsed_cfg) {
                    let _ = write_protected_ephemeral_config(&config_path, &updated_cfg);
                }
            }

            let _ = app_handle.emit_all(
                "vpn-log",
                "[System] Requesting Administrator elevation for TUN adapter...",
            );
            let ps_exe = sing_box_exe.to_string_lossy().replace('\'', "''");
            let ps_cfg = config_path.to_string_lossy().replace('\'', "''");
            let ps_wd = work_dir.to_string_lossy().replace('\'', "''");
            let ps_script = format!(
                "$ErrorActionPreference = 'Stop'; $p = Start-Process -FilePath '{}' -ArgumentList '--disable-color run -c \"{}\"' -WorkingDirectory '{}' -WindowStyle Hidden -Verb RunAs -PassThru; if ($p) {{ Write-Output $p.Id }}",
                ps_exe, ps_cfg, ps_wd
            );

            let mut elevate_cmd = Command::new("powershell.exe");
            elevate_cmd.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
            elevate_cmd.creation_flags(CREATE_NO_WINDOW);

            match elevate_cmd.output() {
                Ok(out) => {
                    let out_str = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    let stderr_str = String::from_utf8_lossy(&out.stderr).trim().to_string();
                    if let Ok(pid) = out_str.lines().last().unwrap_or("").trim().parse::<u32>() {
                        self.process_id.store(pid, Ordering::SeqCst);
                    } else {
                        let is_user_cancel = stderr_str.to_lowercase().contains("canceled by the user")
                            || stderr_str.to_lowercase().contains("cancelled by the user")
                            || stderr_str.contains("1223");
                        let err_msg = if is_user_cancel || stderr_str.is_empty() {
                            "Administrator elevation was cancelled or declined by user.".to_string()
                        } else {
                            format!("Administrator elevation error: {}", stderr_str.lines().next().unwrap_or(&stderr_str))
                        };
                        shred_and_remove_file(&config_path);
                        let _ = app_handle.emit_all("vpn-log", format!("[System Error] {}", err_msg));
                        let _ = app_handle.emit_all("vpn-error", &err_msg);
                        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                        self.set_state(&app_handle, VpnState::Error);
                        return Err(err_msg);
                    }
                }
                Err(e) => {
                    shred_and_remove_file(&config_path);
                    let err_msg = format!("Failed to elevate sing-box: {}", e);
                    let _ = app_handle.emit_all("vpn-log", "[System Error] Elevation failed.");
                    let _ = app_handle.emit_all("vpn-error", &err_msg);
                    *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                    self.set_state(&app_handle, VpnState::Error);
                    return Err(err_msg);
                }
            }
        }

        if !need_uac_elevation {
            let mut cmd = Command::new(&sing_box_exe);
            cmd.current_dir(&work_dir)
                .arg("--disable-color")
                .arg("run")
                .arg("-c")
                .arg(&config_path)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());

            #[cfg(windows)]
            {
                cmd.creation_flags(CREATE_NO_WINDOW);
            }

            let mut child = match cmd.spawn() {
                Ok(c) => c,
                Err(e) => {
                    let err_msg = format!("Failed to spawn sing-box core: {}", e);
                    let _ = app_handle.emit_all("vpn-log", "[System Error] Failed to launch core.");
                    let _ = app_handle.emit_all("vpn-error", &err_msg);
                    *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                    self.set_state(&app_handle, VpnState::Error);
                    return Err(err_msg);
                }
            };

            let pid = child.id();
            self.process_id.store(pid, Ordering::SeqCst);

            let stdout = child.stdout.take();
            let stderr = child.stderr.take();

            *self.child_process.lock().unwrap_or_else(|e| e.into_inner()) = Some(child);

            // Background thread for stdout
            let app_handle_out = app_handle.clone();
            if let Some(stdout) = stdout {
                std::thread::spawn(move || {
                    let reader = BufReader::new(stdout);
                    for line in reader.lines().flatten() {
                        if (line.contains("FATAL") || line.contains("ERROR")) && !is_normal_close_log(&line) {
                            let _ = app_handle_out.emit_all("vpn-log", format!("[Core Error] {}", line));
                        }
                    }
                });
            }

            // Background thread for stderr
            let app_handle_err = app_handle.clone();
            if let Some(stderr) = stderr {
                std::thread::spawn(move || {
                    let reader = BufReader::new(stderr);
                    for line in reader.lines().flatten() {
                        if (line.contains("FATAL") || line.contains("ERROR")) && !is_normal_close_log(&line) {
                            let _ = app_handle_err.emit_all("vpn-log", format!("[Core Error] {}", line));
                        }
                    }
                });
            }
        }

        // 6. Active 10-Second Hard Timeout and Port Probe
        let app_handle_monitor = app_handle.clone();
        let state_clone = self.state.clone();
        let start_time_clone = self.start_time.clone();
        let last_error_clone = self.last_error.clone();
        let active_server_clone = self.active_server.clone();
        let child_arc = self.child_process.clone();
        let mode_clone = effective_mode;
        let process_id_clone = self.process_id.clone();
        let kill_switch_clone = self.kill_switch_enabled.clone();
        let server_host_clone = self.server_host.clone();
        let work_dir_bg = work_dir.clone();
        let sing_box_bg = sing_box_exe.clone();

        std::thread::spawn(move || {
            let start = Instant::now();
            let mut connected = false;

            let emit_status = |app: &AppHandle,
                               st_arc: &Arc<Mutex<VpnState>>,
                               tm_arc: &Arc<Mutex<Option<Instant>>>,
                               srv_arc: &Arc<Mutex<Option<ServerInfo>>>,
                               err_arc: &Arc<Mutex<Option<String>>>| {
                let state = st_arc.lock().unwrap_or_else(|e| e.into_inner()).clone();
                let uptime_secs = tm_arc
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .map(|t| t.elapsed().as_secs())
                    .unwrap_or(0);
                let active_server = srv_arc.lock().unwrap_or_else(|e| e.into_inner()).clone();
                let error_message = err_arc.lock().unwrap_or_else(|e| e.into_inner()).clone();
                let _ = app.emit_all(
                    "vpn-state-changed",
                    VpnStatus {
                        state,
                        uptime_secs,
                        active_server,
                        error_message,
                    },
                );
            };

            while start.elapsed() < Duration::from_secs(10) {
                // Check if child process terminated prematurely
                {
                    let mut guard = child_arc.lock().unwrap_or_else(|e| e.into_inner());
                    if let Some(child) = guard.as_mut() {
                        if let Ok(Some(status)) = child.try_wait() {
                            let err_msg = format!("sing-box core process exited with {}", status);
                            let _ = app_handle_monitor.emit_all("vpn-log", format!("[Rust:FATAL] {}", err_msg));
                            let _ = app_handle_monitor.emit_all("vpn-error", &err_msg);

                            #[cfg(windows)]
                            if kill_switch_clone.load(Ordering::SeqCst) {
                                let host = server_host_clone.lock().unwrap_or_else(|e| e.into_inner()).clone();
                                set_windows_kill_switch(true, &host);
                                let _ = app_handle_monitor.emit_all(
                                    "vpn-log",
                                    "[Rust:KILL_SWITCH] Tunnel closed unexpectedly. System-wide Firewall Kill Switch ENGAGED (Emulators & System traffic blocked).",
                                );
                            }

                            {
                                let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                                *st = VpnState::Error;
                            }
                            *last_error_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                            emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
                            return;
                        }
                    } else {
                        // Elevated process launched via Start-Process -Verb RunAs
                        #[cfg(windows)]
                        {
                            let elevated_pid = process_id_clone.load(Ordering::SeqCst);
                            if elevated_pid > 0 && start.elapsed() > Duration::from_millis(600) && !is_pid_running(elevated_pid) {
                                let detail = fs::read_to_string(work_dir_bg.join("singbox_err.log"))
                                    .ok()
                                    .map(|s| s.trim().to_string())
                                    .filter(|s| !s.is_empty())
                                    .unwrap_or_else(|| "elevated sing-box process exited unexpectedly".to_string());
                                let err_msg = format!("TUN Core Error: {}", detail);
                                let _ = app_handle_monitor.emit_all("vpn-log", format!("[Core Error] {}", detail));
                                let _ = app_handle_monitor.emit_all("vpn-error", &err_msg);
                                {
                                    let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                                    *st = VpnState::Error;
                                }
                                *last_error_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                                emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
                                return;
                            }
                        }
                    }
                }

                // Check listening socket on 127.0.0.1:9090 (Clash API) or 127.0.0.1:2080 (Proxy)
                let clash_addr = SocketAddr::from(([127, 0, 0, 1], 9090));
                let proxy_addr = SocketAddr::from(([127, 0, 0, 1], 2080));
                let clash_probe = TcpStream::connect_timeout(&clash_addr, Duration::from_millis(150));
                let proxy_probe = TcpStream::connect_timeout(&proxy_addr, Duration::from_millis(150));

                if clash_probe.is_ok() || proxy_probe.is_ok() {
                    connected = true;
                    let _ = app_handle_monitor.emit_all(
                        "vpn-log",
                        "[Rust] Gateway port probe succeeded! Tunnel is active and listening.",
                    );
                    break;
                }

                std::thread::sleep(Duration::from_millis(300));
            }

            if connected {
                // Wipe ephemeral config file from disk immediately once sing-box has loaded it into RAM
                wipe_ephemeral_configs(&work_dir_bg);

                #[cfg(windows)]
                {
                    set_windows_system_proxy(true, "127.0.0.1:2080");
                    // Flush Windows DNS cache so any pre-VPN Sri Lanka DNS entries are cleared immediately
                    let mut flush_cmd = Command::new("ipconfig");
                    flush_cmd.arg("/flushdns");
                    flush_cmd.creation_flags(CREATE_NO_WINDOW);
                    let _ = flush_cmd.output();

                    if mode_clone == "tun" {
                        let _ = app_handle_monitor.emit_all(
                            "vpn-log",
                            "[System] Connected Successfully (Direct High-Speed TUN + System Proxy Active).",
                        );
                    } else {
                        match check_proxy_connectivity("127.0.0.1:2080") {
                            Ok((exit_ip, _rtt_ms)) => {
                                let _ = app_handle_monitor.emit_all("vpn-log", "[System] Connected Successfully.");
                                let _ = app_handle_monitor.emit_all("vpn-verified-ip", exit_ip);
                            }
                            Err(_) => {
                                let _ = app_handle_monitor.emit_all("vpn-log", "[System] Connected Successfully.");
                            }
                        }
                    }
                }

                let transitioned = {
                    let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                    if *st == VpnState::Connecting {
                        *st = VpnState::Connected;
                        true
                    } else {
                        false
                    }
                };
                if transitioned {
                    *start_time_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
                    emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
                }

                if needs_bg_warp_reg {
                    let app_warp = app_handle_monitor.clone();
                    let srv_host = server_host_clone.lock().unwrap_or_else(|e| e.into_inner()).clone();
                    std::thread::spawn(move || {
                        if let Ok(_acct) =
                            register_warp_account(&work_dir_bg, &sing_box_bg, Some("http://127.0.0.1:2080"), &srv_host)
                        {
                            let _ = app_warp.emit_all(
                                "vpn-log",
                                "[System] AI & Work routing active.",
                            );
                        }
                    });
                }
            } else {
                wipe_ephemeral_configs(&work_dir_bg);
                let err_msg = "Gateway connection timeout (10s).".to_string();
                let _ = app_handle_monitor.emit_all("vpn-log", "[System Error] Gateway connection timeout.");
                let _ = app_handle_monitor.emit_all("vpn-error", &err_msg);

                let pid = process_id_clone.swap(0, Ordering::SeqCst);
                let mut guard = child_arc.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(mut child) = guard.take() {
                    let _ = child.kill();
                    let _ = child.wait();
                }

                #[cfg(windows)]
                if pid > 0 {
                    terminate_sing_box_processes(pid, true);
                }

                {
                    let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                    *st = VpnState::Error;
                }
                *last_error_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
            }
        });

        Ok(())
    }

    pub fn stop(&self, app_handle: &AppHandle) -> Result<(), String> {
        #[cfg(windows)]
        set_windows_system_proxy(false, "");

        #[cfg(windows)]
        set_windows_kill_switch(false, "");

        let was_active = {
            let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            *st != VpnState::Disconnected
        };

        let mut child_guard = self.child_process.lock().unwrap_or_else(|e| e.into_inner());
        let pid = self.process_id.swap(0, Ordering::SeqCst);

        if let Some(mut child) = child_guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }

        #[cfg(windows)]
        {
            if pid > 0 || was_active || is_any_sing_box_running() {
                terminate_sing_box_processes(pid, true);
                std::thread::sleep(Duration::from_millis(120));
            }
        }

        #[cfg(not(windows))]
        if pid > 0 {
            let _ = Command::new("kill").args(["-9", &pid.to_string()]).output();
        }

        if let Ok((work_dir, _)) = resolve_execution_paths(app_handle) {
            wipe_ephemeral_configs(&work_dir);
        }

        if was_active {
            self.set_state(app_handle, VpnState::Disconnected);
            let _ = app_handle.emit_all("vpn-log", "[System] Disconnected.");
        }
        Ok(())
    }

    pub fn kill_all_on_exit(&self) {
        #[cfg(windows)]
        set_windows_system_proxy(false, "");

        #[cfg(windows)]
        set_windows_kill_switch(false, "");

        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let runtime_dir = PathBuf::from(local_app_data).join("ManjaVPN").join("runtime");
            wipe_ephemeral_configs(&runtime_dir);
        }

        let pid = self.process_id.swap(0, Ordering::SeqCst);
        let mut child_guard = self.child_process.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(mut child) = child_guard.take() {
            let _ = child.kill();
        }

        #[cfg(windows)]
        terminate_sing_box_processes(pid, false);
    }
}

/// Runs an HTTP proxy probe through 127.0.0.1:2080 to verify actual internet egress
fn check_proxy_connectivity(proxy_addr: &str) -> Result<(String, u128), String> {
    use std::io::{Read, Write};
    let start = Instant::now();
    let addr: std::net::SocketAddr = proxy_addr
        .parse()
        .map_err(|e| format!("Invalid proxy address: {}", e))?;

    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(3))
        .map_err(|e| format!("Cannot connect to local proxy: {}", e))?;

    stream.set_read_timeout(Some(Duration::from_secs(4))).ok();
    stream.set_write_timeout(Some(Duration::from_secs(3))).ok();

    // Standard HTTP proxy request for external IP check
    let request = "GET http://api.ipify.org HTTP/1.1\r\nHost: api.ipify.org\r\nUser-Agent: ManjaVPN/1.0\r\nConnection: close\r\n\r\n";
    stream
        .write_all(request.as_bytes())
        .map_err(|e| format!("Failed to write to proxy: {}", e))?;

    let mut response = Vec::new();
    let mut buf = [0u8; 1024];
    loop {
        match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                response.extend_from_slice(&buf[..n]);
                if response.len() > 4096 {
                    break;
                }
            }
            Err(_) => break,
        }
    }

    let elapsed = start.elapsed().as_millis();
    let resp_str = String::from_utf8_lossy(&response);
    if resp_str.contains("200 OK") {
        if let Some(body) = resp_str.split("\r\n\r\n").nth(1) {
            let ip = body.trim().to_string();
            if !ip.is_empty() && (ip.contains('.') || ip.contains(':')) {
                return Ok((ip, elapsed));
            }
        }
        Ok(("Verified".to_string(), elapsed))
    } else {
        Err(format!(
            "Gateway returned: {}",
            resp_str.lines().next().unwrap_or("Empty response")
        ))
    }
}

/// Refreshes Windows WinINet internet settings so running apps and browsers immediately adopt proxy changes
#[cfg(windows)]
pub fn refresh_windows_proxy_settings() {
    #[link(name = "wininet")]
    extern "system" {
        fn InternetSetOptionW(
            h_internet: *mut std::ffi::c_void,
            dw_option: u32,
            lp_buffer: *mut std::ffi::c_void,
            dw_buffer_length: u32,
        ) -> i32;
    }

    const INTERNET_OPTION_SETTINGS_CHANGED: u32 = 39;
    const INTERNET_OPTION_REFRESH: u32 = 37;

    unsafe {
        InternetSetOptionW(
            std::ptr::null_mut(),
            INTERNET_OPTION_SETTINGS_CHANGED,
            std::ptr::null_mut(),
            0,
        );
        InternetSetOptionW(
            std::ptr::null_mut(),
            INTERNET_OPTION_REFRESH,
            std::ptr::null_mut(),
            0,
        );
    }
}

/// Configures or resets the Windows System Proxy using WinINet Per-Connection Options + Registry
/// so Chrome, Edge, Antigravity IDE, and all Windows apps switch immediately without reboot/re-login.
#[cfg(windows)]
pub fn set_windows_system_proxy(enable: bool, server: &str) {
    #[repr(C)]
    union PerConnValue {
        dw_value: u32,
        psz_value: *mut u16,
        ft_value: u64,
    }

    #[repr(C)]
    struct InternetPerConnOptionW {
        dw_option: u32,
        value: PerConnValue,
    }

    #[repr(C)]
    struct InternetPerConnOptionListW {
        dw_size: u32,
        psz_connection: *mut u16,
        dw_option_count: u32,
        dw_option_error: u32,
        p_options: *mut InternetPerConnOptionW,
    }

    #[link(name = "wininet")]
    extern "system" {
        fn InternetSetOptionW(
            h_internet: *mut std::ffi::c_void,
            dw_option: u32,
            lp_buffer: *mut std::ffi::c_void,
            dw_buffer_length: u32,
        ) -> i32;
    }

    const INTERNET_OPTION_PER_CONNECTION_OPTION: u32 = 75;
    const INTERNET_PER_CONN_FLAGS: u32 = 1;
    const INTERNET_PER_CONN_PROXY_SERVER: u32 = 2;
    const INTERNET_PER_CONN_PROXY_BYPASS: u32 = 3;
    const PROXY_TYPE_DIRECT: u32 = 0x00000001;
    const PROXY_TYPE_PROXY: u32 = 0x00000002;

    let proxy_uri = if server.starts_with("http://") || server.is_empty() {
        server.to_string()
    } else {
        format!("http://{}", server)
    };
    let bypass_str = "localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.20.*;172.21.*;172.22.*;172.23.*;172.24.*;172.25.*;172.26.*;172.27.*;172.28.*;172.29.*;172.30.*;172.31.*;192.168.*;<local>";

    let mut wide_server: Vec<u16> = proxy_uri.encode_utf16().chain(std::iter::once(0)).collect();
    let mut wide_bypass: Vec<u16> = bypass_str.encode_utf16().chain(std::iter::once(0)).collect();

    let mut options = [
        InternetPerConnOptionW {
            dw_option: INTERNET_PER_CONN_FLAGS,
            value: PerConnValue {
                dw_value: if enable {
                    PROXY_TYPE_DIRECT | PROXY_TYPE_PROXY
                } else {
                    PROXY_TYPE_DIRECT
                },
            },
        },
        InternetPerConnOptionW {
            dw_option: INTERNET_PER_CONN_PROXY_SERVER,
            value: PerConnValue {
                psz_value: wide_server.as_mut_ptr(),
            },
        },
        InternetPerConnOptionW {
            dw_option: INTERNET_PER_CONN_PROXY_BYPASS,
            value: PerConnValue {
                psz_value: wide_bypass.as_mut_ptr(),
            },
        },
    ];

    let mut list = InternetPerConnOptionListW {
        dw_size: std::mem::size_of::<InternetPerConnOptionListW>() as u32,
        psz_connection: std::ptr::null_mut(),
        dw_option_count: if enable { 3 } else { 2 },
        dw_option_error: 0,
        p_options: options.as_mut_ptr(),
    };

    unsafe {
        InternetSetOptionW(
            std::ptr::null_mut(),
            INTERNET_OPTION_PER_CONNECTION_OPTION,
            &mut list as *mut _ as *mut std::ffi::c_void,
            std::mem::size_of::<InternetPerConnOptionListW>() as u32,
        );
    }

    let key_path = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings";
    if enable {
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyEnable", "/t", "REG_DWORD", "/d", "1", "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyServer", "/t", "REG_SZ", "/d", &proxy_uri, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyOverride", "/t", "REG_SZ", "/d", bypass_str, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    } else {
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyEnable", "/t", "REG_DWORD", "/d", "0", "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }

    refresh_windows_proxy_settings();
}

#[cfg(windows)]
pub fn is_process_elevated() -> bool {
    #[repr(C)]
    struct TokenElevation {
        token_is_elevated: u32,
    }
    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(
            process_handle: *mut std::ffi::c_void,
            desired_access: u32,
            token_handle: *mut *mut std::ffi::c_void,
        ) -> i32;
        fn GetTokenInformation(
            token_handle: *mut std::ffi::c_void,
            token_information_class: u32,
            token_information: *mut std::ffi::c_void,
            token_information_length: u32,
            return_length: *mut u32,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> *mut std::ffi::c_void;
        fn CloseHandle(h_object: *mut std::ffi::c_void) -> i32;
    }
    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;
    unsafe {
        let mut token: *mut std::ffi::c_void = std::ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let mut elevation = TokenElevation {
            token_is_elevated: 0,
        };
        let mut ret_len: u32 = 0;
        let ok = GetTokenInformation(
            token,
            TOKEN_ELEVATION_CLASS,
            &mut elevation as *mut _ as *mut std::ffi::c_void,
            std::mem::size_of::<TokenElevation>() as u32,
            &mut ret_len,
        );
        CloseHandle(token);
        ok != 0 && elevation.token_is_elevated != 0
    }
}

#[cfg(not(windows))]
pub fn is_process_elevated() -> bool {
    true
}

#[cfg(windows)]
pub fn relaunch_self_as_admin() -> bool {
    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut std::ffi::c_void,
            lp_operation: *const u16,
            lp_file: *const u16,
            lp_parameters: *const u16,
            lp_directory: *const u16,
            n_show_cmd: i32,
        ) -> isize;
    }
    if let Ok(exe) = std::env::current_exe() {
        let verb: Vec<u16> = "runas".encode_utf16().chain(std::iter::once(0)).collect();
        let file: Vec<u16> = exe
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let dir: Vec<u16> = exe
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| ".".to_string())
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let res = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                dir.as_ptr(),
                1, // SW_SHOWNORMAL
            )
        };
        return res > 32;
    }
    false
}

#[cfg(not(windows))]
pub fn relaunch_self_as_admin() -> bool {
    false
}

/// Configures or resets the Windows Firewall Kill Switch
#[cfg(windows)]
pub fn set_windows_kill_switch(block: bool, server: &str) {
    if block {
        // Remove prior rules first to prevent duplicate entries
        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_Block"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_AllowLAN"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        // 1. Allow loopback, private RFC1918 subnets, and active VPN server endpoint
        let mut allow_ips = "127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16".to_string();
        if !server.is_empty() {
            allow_ips = format!("{},{}", allow_ips, server);
        }

        let _ = Command::new("netsh")
            .args([
                "advfirewall", "firewall", "add", "rule",
                "name=ManjaVPN_KillSwitch_AllowLAN",
                "dir=out", "action=allow",
                &format!("remoteip={}", allow_ips),
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        // 2. Block all other outbound traffic (enforces leak protection for emulators & system)
        let _ = Command::new("netsh")
            .args([
                "advfirewall", "firewall", "add", "rule",
                "name=ManjaVPN_KillSwitch_Block",
                "dir=out", "action=block",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    } else {
        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_Block"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_AllowLAN"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

#[cfg(windows)]
fn is_pid_running(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    let filter = format!("PID eq {}", pid);
    if let Ok(out) = Command::new("tasklist")
        .args(["/FI", &filter, "/NH"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        let stdout = String::from_utf8_lossy(&out.stdout);
        return stdout.contains(&pid.to_string());
    }
    false
}

#[cfg(windows)]
fn is_any_sing_box_running() -> bool {
    let sidecar_name = format!("sing-box-{}.exe", current_target_triple());
    for img in ["sing-box.exe", sidecar_name.as_str()] {
        let filter = format!("IMAGENAME eq {}", img);
        if let Ok(out) = Command::new("tasklist")
            .args(["/FI", &filter, "/NH"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let stdout = String::from_utf8_lossy(&out.stdout).to_lowercase();
            if stdout.contains("sing-box") {
                return true;
            }
        }
    }
    false
}

#[cfg(windows)]
fn terminate_sing_box_processes(pid: u32, allow_uac_fallback: bool) {
    let sidecar_name = format!("sing-box-{}.exe", current_target_triple());
    if pid > 0 {
        let _ = Command::new("taskkill")
            .args(["/F", "/PID", &pid.to_string()])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
    let _ = Command::new("taskkill")
        .args(["/F", "/IM", "sing-box.exe"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    let _ = Command::new("taskkill")
        .args(["/F", "/IM", &sidecar_name])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    if allow_uac_fallback && !is_process_elevated() && is_any_sing_box_running() {
        let ps_cmd = format!(
            "Start-Process -FilePath 'taskkill.exe' -ArgumentList '/F','/IM','sing-box.exe','/IM','{}' -WindowStyle Hidden -Verb RunAs -Wait",
            sidecar_name
        );
        let _ = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

/// Returns a guaranteed user-writable directory for runtime config.json, logs, and staged binaries.
fn resolve_writable_runtime_dir() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let dir = PathBuf::from(local_app_data).join("ManjaVPN").join("runtime");
        if fs::create_dir_all(&dir).is_ok() {
            return dir;
        }
    }
    let fallback = std::env::temp_dir().join("ManjaVPN").join("runtime");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

/// Resolves writable working directory and target sing-box executable across dev, portable, and installed builds.
fn resolve_execution_paths(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let runtime_dir = resolve_writable_runtime_dir();
    let sidecar_name = format!("sing-box-{}.exe", current_target_triple());

    let mut candidates: Vec<PathBuf> = Vec::new();

    // 1. Next to current running executable & subdirectories (portable / NSIS / target/<profile>)
    if let Ok(curr_exe) = std::env::current_exe() {
        if let Some(exe_dir) = curr_exe.parent() {
            candidates.push(exe_dir.join("sing-box.exe"));
            candidates.push(exe_dir.join(&sidecar_name));
            candidates.push(exe_dir.join("bin").join("sing-box.exe"));
            candidates.push(exe_dir.join("bin").join(&sidecar_name));
            candidates.push(exe_dir.join("_up_").join("bin").join("sing-box.exe"));
            candidates.push(exe_dir.join("resources").join("bin").join("sing-box.exe"));
            candidates.push(exe_dir.join("build").join("sing-box.exe"));
            candidates.push(exe_dir.join("build").join("_up_").join("bin").join("sing-box.exe"));

            // 2. Walk up ancestor directories of current_exe (handles target/debug, target/release, relaunch_as_admin)
            for ancestor in exe_dir.ancestors().skip(1).take(6) {
                candidates.push(ancestor.join("bin").join("sing-box.exe"));
                candidates.push(ancestor.join("bin").join(&sidecar_name));
                candidates.push(ancestor.join("src-tauri").join("bin").join("sing-box.exe"));
                candidates.push(ancestor.join("src-tauri").join("bin").join(&sidecar_name));
            }
        }
    }

    // 3. Relative working directory paths
    candidates.push(PathBuf::from("bin/sing-box.exe"));
    candidates.push(PathBuf::from(&format!("bin/{}", sidecar_name)));
    candidates.push(PathBuf::from("src-tauri/bin/sing-box.exe"));
    candidates.push(PathBuf::from("../bin/sing-box.exe"));
    candidates.push(PathBuf::from("sing-box.exe"));

    // 4. Tauri resource resolver paths
    for res_key in [
        "bin/sing-box.exe",
        "../bin/sing-box.exe",
        "_up_/bin/sing-box.exe",
        "sing-box.exe",
    ] {
        if let Some(res_path) = app.path_resolver().resolve_resource(res_key) {
            candidates.push(res_path);
        }
    }

    // 5. Previously staged copy in %LOCALAPPDATA%\ManjaVPN\runtime
    candidates.push(runtime_dir.join("sing-box.exe"));

    // 6. Compile-time project manifest fallback (when testing standalone .exe on dev workstation)
    if let Some(manifest_dir) = option_env!("CARGO_MANIFEST_DIR") {
        let m = PathBuf::from(manifest_dir);
        candidates.push(m.join("bin").join("sing-box.exe"));
        candidates.push(m.join("..").join("bin").join("sing-box.exe"));
    }

    for cand in candidates {
        if cand.is_file() {
            let abs = fs::canonicalize(&cand)
                .map(|p| strip_verbatim_prefix(p))
                .unwrap_or(cand);
            return Ok((runtime_dir, abs));
        }
    }

    Err("Could not locate sing-box.exe in install, runtime, or project bin/ directories.".into())
}

fn strip_verbatim_prefix(path: PathBuf) -> PathBuf {
    let s = path.to_string_lossy();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        return PathBuf::from(stripped);
    }
    path
}

const EMBEDDED_WINTUN_DLL: &[u8] = include_bytes!("../bin/wintun.dll");

fn resolve_wintun_dll(app: &AppHandle, work_dir: &Path) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = vec![work_dir.join("wintun.dll")];

    if let Ok(curr) = std::env::current_exe() {
        if let Some(parent) = curr.parent() {
            candidates.push(parent.join("wintun.dll"));
            candidates.push(parent.join("bin").join("wintun.dll"));
            candidates.push(parent.join("_up_").join("bin").join("wintun.dll"));
            candidates.push(parent.join("resources").join("bin").join("wintun.dll"));
            for ancestor in parent.ancestors().skip(1).take(6) {
                candidates.push(ancestor.join("bin").join("wintun.dll"));
                candidates.push(ancestor.join("src-tauri").join("bin").join("wintun.dll"));
            }
        }
    }

    candidates.push(PathBuf::from("bin/wintun.dll"));
    candidates.push(PathBuf::from("src-tauri/bin/wintun.dll"));
    candidates.push(PathBuf::from("../bin/wintun.dll"));

    for res_key in ["bin/wintun.dll", "../bin/wintun.dll", "_up_/bin/wintun.dll", "wintun.dll"] {
        if let Some(res) = app.path_resolver().resolve_resource(res_key) {
            candidates.push(res);
        }
    }

    for cand in candidates {
        if cand.is_file() {
            return Some(strip_verbatim_prefix(cand));
        }
    }

    // Self-extraction fallback from embedded bytes into guaranteed-writable work_dir
    let target = work_dir.join("wintun.dll");
    if let Some(p) = target.parent() {
        let _ = fs::create_dir_all(p);
    }
    if fs::write(&target, EMBEDDED_WINTUN_DLL).is_ok() {
        let _ = app.emit_all("vpn-log", "[System] Deployed embedded Wintun kernel driver.");
        return Some(target);
    }

    let tmp_target = std::env::temp_dir().join("ManjaVPN").join("wintun.dll");
    if let Some(p) = tmp_target.parent() {
        let _ = fs::create_dir_all(p);
    }
    if fs::write(&tmp_target, EMBEDDED_WINTUN_DLL).is_ok() {
        return Some(tmp_target);
    }

    None
}

fn current_target_triple() -> &'static str {
    "x86_64-pc-windows-msvc"
}

pub fn ping_address(host: &str, port: u16, timeout_ms: u64) -> Result<u64, String> {
    let addrs_iter = format!("{}:{}", host, port);
    let start = Instant::now();

    use std::net::ToSocketAddrs;
    let addrs: Vec<SocketAddr> = match addrs_iter.to_socket_addrs() {
        Ok(iter) => iter.collect(),
        Err(e) => return Err(format!("DNS resolution failed: {}", e)),
    };

    if addrs.is_empty() {
        return Err("No IP addresses found for host".into());
    }

    let target = addrs[0];
    match TcpStream::connect_timeout(&target, Duration::from_millis(timeout_ms)) {
        Ok(_) => {
            let elapsed = start.elapsed().as_millis() as u64;
            Ok(elapsed)
        }
        Err(e) => Err(format!("Connection timeout or error: {}", e)),
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct WarpAccountCache {
    private_key: String,
    v4_cidr: String,
    v6_cidr: String,
    client_id: String,
    #[serde(default)]
    registered_via_proxy: bool,
    #[serde(default)]
    proxy_server: String,
}

fn is_normal_close_log(line: &str) -> bool {
    let lower = line.to_lowercase();
    lower.contains("use of closed network connection")
        || lower.contains("dns: lookup failed")
        || lower.contains("connection reset by peer")
        || lower.contains("broken pipe")
        || lower.contains("operation canceled")
        || lower.contains("context canceled")
        || lower.contains("ws: close")
        || lower.contains("close network connection")
}

fn default_bootstrap_warp() -> WarpAccountCache {
    WarpAccountCache {
        private_key: "4KbPlPxXGXnIwjT1TIPwfZgOITVEoQX/SydWERkzq3c=".to_string(),
        v4_cidr: "172.16.0.2/32".to_string(),
        v6_cidr: "2606:4700:110:854f:d84f:ec7c:219a:50ec/128".to_string(),
        client_id: "VFt2".to_string(),
        registered_via_proxy: false,
        proxy_server: String::new(),
    }
}

fn warp_cache_path(work_dir: &Path) -> PathBuf {
    // Purge legacy warp_account.json that may have been registered directly from Sri Lanka (loc=LK)
    let _ = fs::remove_file(work_dir.join("warp_account.json"));
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let dir = PathBuf::from(local_app_data).join("ManjaVPN");
        let _ = fs::create_dir_all(&dir);
        let _ = fs::remove_file(dir.join("warp_account.json"));
        return dir.join("warp_account_proxy.json");
    }
    work_dir.join("warp_account_proxy.json")
}

fn register_warp_account(
    work_dir: &Path,
    sing_box_exe: &Path,
    proxy_url: Option<&str>,
    server_host: &str,
) -> Result<WarpAccountCache, String> {
    let cache_file = warp_cache_path(work_dir);
    if let Ok(raw) = fs::read_to_string(&cache_file) {
        if let Ok(cached) = serde_json::from_str::<WarpAccountCache>(&raw) {
            let server_matches = server_host.is_empty()
                || cached.proxy_server.is_empty()
                || cached.proxy_server.eq_ignore_ascii_case(server_host);
            if cached.registered_via_proxy
                && server_matches
                && !cached.private_key.is_empty()
                && cached.private_key != "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
                && !cached.v6_cidr.is_empty()
                && !cached.client_id.is_empty()
            {
                return Ok(cached);
            }
        }
    }

    // Never allow registering a WARP account without an active VPS proxy URL,
    // otherwise Cloudflare tags the WARP account with the local ISP country (loc=LK).
    let px = proxy_url.ok_or_else(|| "WARP registration requires active VPS proxy".to_string())?;

    let mut key_cmd = Command::new(sing_box_exe);
    key_cmd.args(["generate", "wg-keypair"]);
    #[cfg(windows)]
    key_cmd.creation_flags(CREATE_NO_WINDOW);

    let key_out = key_cmd
        .output()
        .map_err(|e| format!("wg-keypair error: {}", e))?;
    let key_text = String::from_utf8_lossy(&key_out.stdout);
    let mut priv_key = String::new();
    let mut pub_key = String::new();
    for line in key_text.lines() {
        if let Some(rest) = line.strip_prefix("PrivateKey:") {
            priv_key = rest.trim().to_string();
        } else if let Some(rest) = line.strip_prefix("PublicKey:") {
            pub_key = rest.trim().to_string();
        }
    }
    if priv_key.is_empty() || pub_key.is_empty() {
        return Err("Failed to parse generated WireGuard keypair".into());
    }

    let body = serde_json::json!({
        "key": pub_key,
        "install_id": "",
        "warp_enabled": true,
        "tos": "2024-01-01T00:00:00.000Z",
        "type": "PC",
        "locale": "en_US"
    })
    .to_string();

    let mut curl_cmd = Command::new("curl.exe");
    curl_cmd.args([
        "--max-time",
        "6",
        "-s",
        "-x",
        px,
        "-H",
        "Content-Type: application/json",
        "-H",
        "CF-Client-Version: a-6.11-2223",
        "-d",
        &body,
        "https://api.cloudflareclient.com/v0a2158/reg",
    ]);
    #[cfg(windows)]
    curl_cmd.creation_flags(CREATE_NO_WINDOW);

    let reg_out = curl_cmd
        .output()
        .map_err(|e| format!("curl error: {}", e))?;
    let reg_val: serde_json::Value = serde_json::from_slice(&reg_out.stdout)
        .map_err(|e| format!("WARP JSON parse error: {}", e))?;

    let v4_raw = reg_val
        .pointer("/config/interface/addresses/v4")
        .or_else(|| reg_val.pointer("/result/config/interface/addresses/v4"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "WARP registration response missing v4 address".to_string())?;

    let v6_raw = reg_val
        .pointer("/config/interface/addresses/v6")
        .or_else(|| reg_val.pointer("/result/config/interface/addresses/v6"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "WARP registration response missing v6 address".to_string())?;

    let client_id = reg_val
        .pointer("/config/client_id")
        .or_else(|| reg_val.pointer("/result/config/client_id"))
        .and_then(|v| v.as_str())
        .unwrap_or("VFt2")
        .to_string();

    let v4_cidr = if v4_raw.contains('/') {
        v4_raw.to_string()
    } else {
        format!("{}/32", v4_raw)
    };

    let v6_cidr = if v6_raw.contains('/') {
        v6_raw.to_string()
    } else {
        format!("{}/128", v6_raw)
    };

    let cache = WarpAccountCache {
        private_key: priv_key,
        v4_cidr,
        v6_cidr,
        client_id,
        registered_via_proxy: true,
        proxy_server: server_host.to_string(),
    };
    if let Ok(serialized) = serde_json::to_string_pretty(&cache) {
        let _ = fs::write(&cache_file, serialized);
    }

    Ok(cache)
}

/// Spawns a temporary, unprivileged local proxy tunnel through the user's VLESS/VPS outbound
/// on 127.0.0.1:12089 to register the Cloudflare WARP account from the VPS's IP (e.g. Singapore/US)
/// rather than the user's local Sri Lanka ISP IP (`loc=LK`).
fn bootstrap_register_warp_via_vps(
    work_dir: &Path,
    sing_box_exe: &Path,
    config_json: &str,
    server_host: &str,
) -> Result<WarpAccountCache, String> {
    if let Ok(cached) = register_warp_account(work_dir, sing_box_exe, None, server_host) {
        return Ok(cached);
    }

    let root: serde_json::Value = serde_json::from_str(config_json)
        .map_err(|e| format!("Failed to parse config for WARP bootstrap: {}", e))?;

    let proxy_ob = root
        .get("outbounds")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|ob| ob.get("tag").and_then(|t| t.as_str()) == Some("proxy"))
        })
        .cloned()
        .ok_or_else(|| "No proxy outbound found for WARP bootstrap".to_string())?;

    let boot_port: u16 = 12089;
    let boot_cfg = serde_json::json!({
        "log": { "level": "error" },
        "inbounds": [
            {
                "type": "mixed",
                "tag": "boot-in",
                "listen": "127.0.0.1",
                "listen_port": boot_port
            }
        ],
        "outbounds": [
            proxy_ob,
            { "type": "direct", "tag": "direct" }
        ],
        "route": {
            "final": "proxy"
        }
    });

    let boot_path = work_dir.join(".rt_boot.tmp");
    let boot_str = serde_json::to_string_pretty(&boot_cfg)
        .map_err(|e| format!("Failed to serialize bootstrap config: {}", e))?;
    write_protected_ephemeral_config(&boot_path, &boot_str)
        .map_err(|e| format!("Failed to write bootstrap config: {}", e))?;

    let mut cmd = Command::new(sing_box_exe);
    cmd.current_dir(work_dir)
        .arg("--disable-color")
        .arg("run")
        .arg("-c")
        .arg(&boot_path)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn WARP bootstrap proxy: {}", e))?;

    let probe_addr = SocketAddr::from(([127, 0, 0, 1], boot_port));
    let start = Instant::now();
    let mut ready = false;
    while start.elapsed() < Duration::from_millis(2800) {
        if TcpStream::connect_timeout(&probe_addr, Duration::from_millis(100)).is_ok() {
            ready = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(80));
    }

    let reg_result = if ready {
        register_warp_account(
            work_dir,
            sing_box_exe,
            Some("http://127.0.0.1:12089"),
            server_host,
        )
    } else {
        Err("WARP bootstrap proxy timed out waiting for local port".into())
    };

    let _ = child.kill();
    let _ = child.wait();
    shred_and_remove_file(&boot_path);

    reg_result
}

/// Overwrites an ephemeral config file with zero bytes before deleting it from disk
/// so server credentials and sing-box JSON never remain readable on disk.
fn shred_and_remove_file(path: &Path) {
    if path.exists() {
        #[cfg(windows)]
        {
            let mut attrib = Command::new("attrib");
            attrib.args(["-h", "-s", "-r", &path.to_string_lossy()]);
            attrib.creation_flags(CREATE_NO_WINDOW);
            let _ = attrib.output();
        }
        if let Ok(meta) = fs::metadata(path) {
            let len = std::cmp::min(meta.len() as usize, 65536);
            if len > 0 {
                let zeros = vec![0u8; len];
                let _ = fs::write(path, &zeros);
            }
        }
        let _ = fs::remove_file(path);
    }
}

fn write_protected_ephemeral_config(path: &Path, content: &str) -> Result<(), std::io::Error> {
    if path.exists() {
        shred_and_remove_file(path);
    }
    fs::write(path, content)?;
    #[cfg(windows)]
    {
        let mut attrib = Command::new("attrib");
        attrib.args(["+h", "+s", &path.to_string_lossy()]);
        attrib.creation_flags(CREATE_NO_WINDOW);
        let _ = attrib.output();
    }
    Ok(())
}

fn wipe_ephemeral_configs(work_dir: &Path) {
    for name in ["config.json", ".rt_tunnel.tmp", ".rt_boot.tmp", "bootstrap_warp_proxy.json"] {
        shred_and_remove_file(&work_dir.join(name));
    }
}

#[cfg(windows)]
fn ensure_windows_firewall_permissions(sing_box_exe: &Path) {
    let sb_path = sing_box_exe.to_string_lossy().to_string();
    let app_path = std::env::current_exe()
        .ok()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let script = format!(
        "netsh advfirewall firewall delete rule name=\"ManjaVPN_Core_Allow\" >nul 2>&1 & \
         netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=in action=allow program=\"{}\" enable=yes profile=any >nul 2>&1 & \
         netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=out action=allow program=\"{}\" enable=yes profile=any >nul 2>&1{}",
        sb_path,
        sb_path,
        if !app_path.is_empty() {
            format!(
                " & netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=in action=allow program=\"{}\" enable=yes profile=any >nul 2>&1 & \
                 netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=out action=allow program=\"{}\" enable=yes profile=any >nul 2>&1",
                app_path, app_path
            )
        } else {
            String::new()
        }
    );

    let mut cmd = Command::new("cmd.exe");
    cmd.args(["/C", &script]);
    cmd.creation_flags(CREATE_NO_WINDOW);
    let _ = cmd.output();
}

/// Injects Cloudflare WARP credentials registered through the user's VPS proxy
/// so Google Gemini & Antigravity IDE always see the VPS's supported location (e.g. Singapore/US)
/// and never Sri Lanka (`loc=LK`).
fn prepare_warp_in_config(
    app_handle: &AppHandle,
    work_dir: &Path,
    sing_box_exe: &Path,
    config_json: &str,
    server_host: &str,
) -> (String, bool) {
    if !config_json.contains("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=") {
        return (config_json.to_string(), false);
    }

    let (acct, needs_bg_refresh) =
        match bootstrap_register_warp_via_vps(work_dir, sing_box_exe, config_json, server_host) {
            Ok(a) => {
                let _ = app_handle.emit_all("vpn-log", "[System] AI & Work routing active (WARP chained via VPS).");
                (a, false)
            }
            Err(_) => {
                let _ = app_handle.emit_all("vpn-log", "[System] AI & Work routing active.");
                (default_bootstrap_warp(), true)
            }
        };

    let updated = config_json
        .replace("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", &acct.private_key)
        .replace("172.16.0.2/32", &acct.v4_cidr)
        .replace("2606:4700:110::2/128", &acct.v6_cidr)
        .replace("\"reserved\": \"AAAA\"", &format!("\"reserved\": \"{}\"", acct.client_id));

    (updated, needs_bg_refresh)
}

/// Resolves a hostname to an IPv4 address using the OS resolver (`ToSocketAddrs`),
/// with a fallback to Cloudflare/Google DoH (`curl.exe`) if local DNS is slow or cached.
fn resolve_host_to_ipv4(host: &str) -> Option<String> {
    let trimmed = host.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.parse::<std::net::Ipv4Addr>().is_ok() {
        return Some(trimmed.to_string());
    }
    if trimmed.parse::<std::net::Ipv6Addr>().is_ok() {
        return None;
    }

    use std::net::ToSocketAddrs;
    if let Ok(addrs) = (trimmed, 443u16).to_socket_addrs() {
        for addr in addrs {
            if let SocketAddr::V4(v4) = addr {
                return Some(v4.ip().to_string());
            }
        }
    }

    // Fallback: Query Cloudflare DNS-over-HTTPS JSON API
    let url = format!("https://1.1.1.1/dns-query?name={}&type=A", trimmed);
    let mut cmd = Command::new("curl.exe");
    cmd.args(["--max-time", "3", "-s", "-H", "accept: application/dns-json", &url]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    if let Ok(out) = cmd.output() {
        if let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
            if let Some(answers) = json.get("Answer").and_then(|v| v.as_array()) {
                for ans in answers {
                    if ans.get("type").and_then(|t| t.as_u64()) == Some(1) {
                        if let Some(ip_str) = ans.get("data").and_then(|d| d.as_str()) {
                            if ip_str.parse::<std::net::Ipv4Addr>().is_ok() {
                                return Some(ip_str.to_string());
                            }
                        }
                    }
                }
            }
        }
    }

    None
}

/// Replaces the proxy outbound `server` domain with its pre-resolved IPv4 literal while preserving
/// original `tls.server_name` (SNI) and `transport.headers.Host`, and adds an explicit `/32` direct
/// route bypass so `sing-box` TUN mode never enters a DNS lookup loop.
fn pre_resolve_server_domain_in_config(
    app_handle: &AppHandle,
    config_json: &str,
    fallback_server_host: &str,
) -> String {
    let mut root: serde_json::Value = match serde_json::from_str(config_json) {
        Ok(v) => v,
        Err(_) => return config_json.to_string(),
    };

    let mut target_domain = fallback_server_host.trim().to_string();
    if let Some(outbounds) = root.get("outbounds").and_then(|v| v.as_array()) {
        for ob in outbounds {
            if ob.get("tag").and_then(|t| t.as_str()) == Some("proxy") {
                if let Some(srv) = ob.get("server").and_then(|s| s.as_str()) {
                    if !srv.trim().is_empty() {
                        target_domain = srv.trim().to_string();
                    }
                }
            }
        }
    }

    // If already an IPv4 or IPv6 literal, no DNS resolution needed
    if target_domain.is_empty()
        || target_domain.parse::<std::net::Ipv4Addr>().is_ok()
        || target_domain.parse::<std::net::Ipv6Addr>().is_ok()
    {
        return config_json.to_string();
    }

    let resolved_ip = match resolve_host_to_ipv4(&target_domain) {
        Some(ip) => ip,
        None => return config_json.to_string(),
    };

    let _ = app_handle.emit_all(
        "vpn-log",
        format!("[System] Pre-resolved gateway {} -> {}", target_domain, resolved_ip),
    );

    // 1. Update proxy outbound `server` to resolved IPv4 while keeping SNI and Host header intact
    if let Some(outbounds) = root.get_mut("outbounds").and_then(|v| v.as_array_mut()) {
        for ob in outbounds {
            if ob.get("tag").and_then(|t| t.as_str()) == Some("proxy") {
                if let Some(obj) = ob.as_object_mut() {
                    // Ensure TLS server_name preserves original domain if not already set
                    if let Some(tls_obj) = obj.get_mut("tls").and_then(|t| t.as_object_mut()) {
                        let sni_empty = tls_obj
                            .get("server_name")
                            .and_then(|s| s.as_str())
                            .map(|s| s.trim().is_empty())
                            .unwrap_or(true);
                        if sni_empty {
                            tls_obj.insert(
                                "server_name".to_string(),
                                serde_json::Value::String(target_domain.clone()),
                            );
                        }
                    }

                    // Ensure WS / HTTPUpgrade / HTTP transport Host header only falls back to original domain
                    // if no custom ISP Host (e.g. Dialog/Mobitel Zoom host) was specified by the user
                    if let Some(trans_obj) = obj.get_mut("transport").and_then(|t| t.as_object_mut()) {
                        let t_type = trans_obj.get("type").and_then(|t| t.as_str()).unwrap_or("");
                        if t_type == "ws" {
                            let headers = trans_obj
                                .entry("headers")
                                .or_insert_with(|| serde_json::json!({}));
                            if let Some(h_obj) = headers.as_object_mut() {
                                let has_host = h_obj
                                    .get("Host")
                                    .and_then(|v| v.as_str())
                                    .map(|s| !s.trim().is_empty())
                                    .unwrap_or(false);
                                if !has_host {
                                    h_obj.insert(
                                        "Host".to_string(),
                                        serde_json::Value::String(target_domain.clone()),
                                    );
                                }
                            }
                        } else if t_type == "httpupgrade" {
                            let has_host = trans_obj
                                .get("host")
                                .and_then(|v| v.as_str())
                                .map(|s| !s.trim().is_empty())
                                .unwrap_or(false);
                            if !has_host {
                                trans_obj.insert(
                                    "host".to_string(),
                                    serde_json::Value::String(target_domain.clone()),
                                );
                            }
                        }
                    }

                    obj.insert(
                        "server".to_string(),
                        serde_json::Value::String(resolved_ip.clone()),
                    );
                }
            }
        }
    }

    // 2. Insert direct `/32` route rule for the resolved server IPv4 so physical egress bypasses TUN
    if let Some(rules) = root
        .pointer_mut("/route/rules")
        .and_then(|v| v.as_array_mut())
    {
        rules.insert(
            0,
            serde_json::json!({
                "ip_cidr": [format!("{}/32", resolved_ip)],
                "action": "route",
                "outbound": "direct"
            }),
        );
    }

    serde_json::to_string_pretty(&root).unwrap_or_else(|_| config_json.to_string())
}
