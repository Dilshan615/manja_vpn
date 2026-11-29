#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod vpn;

#[cfg(windows)]
#[link(name = "api-ms-win-core-synch-l1-2-0", kind = "raw-dylib")]
extern "system" {
    fn WaitOnAddress(
        address: *const std::ffi::c_void,
        compare_address: *const std::ffi::c_void,
        address_size: usize,
        dw_milliseconds: u32,
    ) -> i32;
    fn WakeByAddressSingle(address: *const std::ffi::c_void);
    fn WakeByAddressAll(address: *const std::ffi::c_void);
}

#[cfg(windows)]
#[used]
static _FORCE_WIN_SYNCH_RAW_DYLIB: [unsafe extern "system" fn(*const std::ffi::c_void); 2] =
    [WakeByAddressSingle, WakeByAddressAll];

#[cfg(windows)]
#[used]
static _FORCE_WIN_WAIT_RAW_DYLIB: unsafe extern "system" fn(
    *const std::ffi::c_void,
    *const std::ffi::c_void,
    usize,
    u32,
) -> i32 = WaitOnAddress;

use std::sync::Arc;
use tauri::{
    CustomMenuItem, Manager, RunEvent, State, SystemTray, SystemTrayEvent, SystemTrayMenu,
    SystemTrayMenuItem, WindowEvent,
};
use vpn::{
    encrypt_share_link_with_master_key, inspect_locked_code_metadata, is_process_elevated,
    ping_address, relaunch_self_as_admin, DynamicNetworkEnv, LockedProfileMetadata, ServerInfo,
    VpnManager, VpnStatus,
};

struct AppState {
    vpn: Arc<VpnManager>,
}

#[tauri::command]
async fn start_vpn(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    config_json: String,
    server_info: ServerInfo,
) -> Result<(), String> {
    state.vpn.start(app_handle, config_json, server_info)
}

#[tauri::command]
async fn stop_vpn(app_handle: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.vpn.stop(&app_handle)
}

#[tauri::command]
fn get_vpn_status(state: State<'_, AppState>) -> Result<VpnStatus, String> {
    Ok(state.vpn.get_status())
}

#[tauri::command]
fn get_dynamic_network_env(state: State<'_, AppState>) -> Result<DynamicNetworkEnv, String> {
    Ok(state.vpn.scan_dynamic_network_env())
}

#[tauri::command]
fn encrypt_server_link(raw_link: String) -> Result<String, String> {
    encrypt_share_link_with_master_key(&raw_link)
}

#[tauri::command]
fn inspect_locked_link(input_link: String) -> Result<LockedProfileMetadata, String> {
    inspect_locked_code_metadata(&input_link)
}

#[tauri::command]
async fn shutdown_and_wipe_app(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let _ = state.vpn.stop(&app_handle);
    state.vpn.kill_all_on_exit();
    std::process::exit(0);
}

#[tauri::command]
async fn ping_server(address: String, port: u16) -> Result<u64, String> {
    tokio::task::spawn_blocking(move || ping_address(&address, port, 2500))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn check_is_admin() -> bool {
    is_process_elevated()
}

#[tauri::command]
fn relaunch_as_admin(app_handle: tauri::AppHandle, state: State<'_, AppState>) -> bool {
    if is_process_elevated() {
        return true;
    }
    // In `tauri dev` mode, exiting the debug process terminates Vite on localhost:1420.
    // Let VpnManager elevate sing-box.exe directly via UAC when connecting in dev mode.
    if cfg!(debug_assertions) {
        return false;
    }
    if relaunch_self_as_admin() {
        let _ = state.vpn.stop(&app_handle);
        state.vpn.kill_all_on_exit();
        std::process::exit(0);
    }
    false
}

fn crash_log_path() -> std::path::PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            return dir.join("crash_log.txt");
        }
    }
    std::path::PathBuf::from("crash_log.txt")
}

fn create_system_tray() -> SystemTray {
    let open = CustomMenuItem::new("open".to_string(), "Open Manja VPN");
    let toggle = CustomMenuItem::new("toggle".to_string(), "Connect / Disconnect");
    let quit = CustomMenuItem::new("quit".to_string(), "Exit / Quit");

    let tray_menu = SystemTrayMenu::new()
        .add_item(open)
        .add_native_item(SystemTrayMenuItem::Separator)
        .add_item(toggle)
        .add_native_item(SystemTrayMenuItem::Separator)
        .add_item(quit);

    SystemTray::new().with_menu(tray_menu)
}

fn main() {
    // 1. Crash Hook: Catch any panic in Rust and dump next to executable
    std::panic::set_hook(Box::new(|panic_info| {
        let location = panic_info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown location".to_string());
        let payload = if let Some(s) = panic_info.payload().downcast_ref::<&str>() {
            (*s).to_string()
        } else if let Some(s) = panic_info.payload().downcast_ref::<String>() {
            s.clone()
        } else {
            "Non-string panic payload".to_string()
        };
        let log = format!(
            "Timestamp: {:?}\nLocation: {}\nPanic Payload: {}\n",
            std::time::SystemTime::now(),
            location,
            payload
        );
        let _ = std::fs::write(crash_log_path(), &log);
        eprintln!("{}", log);
    }));

    // 2. Give WebView2 a dedicated writable User Data Folder in %LOCALAPPDATA%
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let wv2_dir = std::path::PathBuf::from(local_app_data)
            .join("ManjaVPN")
            .join("EBWebView");
        let _ = std::fs::create_dir_all(&wv2_dir);
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", wv2_dir);
    }

    let vpn_manager = Arc::new(VpnManager::new());
    let vpn_for_exit = vpn_manager.clone();

    let system_tray = create_system_tray();

    let app = match tauri::Builder::default()
        .manage(AppState {
            vpn: vpn_manager.clone(),
        })
        .system_tray(system_tray)
        .on_system_tray_event(|app, event| match event {
            SystemTrayEvent::LeftClick { .. } | SystemTrayEvent::DoubleClick { .. } => {
                if let Some(window) = app.get_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }
            SystemTrayEvent::MenuItemClick { id, .. } => match id.as_str() {
                "open" => {
                    if let Some(window) = app.get_window("main") {
                        let _ = window.show();
                        let _ = window.unminimize();
                        let _ = window.set_focus();
                    }
                }
                "toggle" => {
                    let _ = app.emit_all("tray-toggle-vpn", ());
                }
                "quit" => {
                    if let Some(state) = app.try_state::<AppState>() {
                        let _ = state.vpn.stop(app);
                        state.vpn.kill_all_on_exit();
                    }
                    std::process::exit(0);
                }
                _ => {}
            },
            _ => {}
        })
        .on_window_event(|event| {
            if let WindowEvent::CloseRequested { .. } = event.event() {
                let app = event.window().app_handle();
                if let Some(state) = app.try_state::<AppState>() {
                    let _ = state.vpn.stop(&app);
                    state.vpn.kill_all_on_exit();
                }
                std::process::exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![
            start_vpn,
            stop_vpn,
            get_vpn_status,
            get_dynamic_network_env,
            encrypt_server_link,
            inspect_locked_link,
            shutdown_and_wipe_app,
            ping_server,
            check_is_admin,
            relaunch_as_admin
        ])
        .build(tauri::generate_context!())
    {
        Ok(app) => app,
        Err(e) => {
            let msg = format!("Critical Error initializing Tauri: {}", e);
            let _ = std::fs::write(crash_log_path(), &msg);
            eprintln!("{}", msg);
            return;
        }
    };

    app.run(move |_app_handle, event| {
        if let RunEvent::Exit = event {
            vpn_for_exit.kill_all_on_exit();
        }
    });
}
