#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod vpn;

use std::sync::Arc;
use tauri::{
    CustomMenuItem, Manager, RunEvent, State, SystemTray, SystemTrayEvent, SystemTrayMenu,
    SystemTrayMenuItem, WindowEvent,
};
use vpn::{ping_address, ServerInfo, VpnManager, VpnStatus};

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
async fn ping_server(address: String, port: u16) -> Result<u64, String> {
    tokio::task::spawn_blocking(move || ping_address(&address, port, 2500))
        .await
        .map_err(|e| e.to_string())?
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
    // 1. Crash Hook: Catch any panic in Rust and dump to crash_log.txt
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
        let _ = std::fs::write("crash_log.txt", &log);
        eprintln!("{}", log);
    }));

    // 2. Prevent Windows WebView2 GPU / Composition crashes on clicks
    std::env::set_var(
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "--disable-gpu-compositing --disable-features=RendererCodeIntegrity"
    );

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
            if let WindowEvent::CloseRequested { api, .. } = event.event() {
                let _ = event.window().hide();
                api.prevent_close();
            }
        })
        .invoke_handler(tauri::generate_handler![
            start_vpn,
            stop_vpn,
            get_vpn_status,
            ping_server
        ])
        .build(tauri::generate_context!())
    {
        Ok(app) => app,
        Err(e) => {
            let msg = format!("Critical Error initializing Tauri: {}", e);
            let _ = std::fs::write("crash_log.txt", &msg);
            eprintln!("{}", msg);
            return;
        }
    };

    app.run(move |_app_handle, event| {
        if let RunEvent::Exit = event {
            // Guarantee child process is terminated when app exits
            vpn_for_exit.kill_all_on_exit();
        }
    });
}
