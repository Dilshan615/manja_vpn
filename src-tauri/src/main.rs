#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod vpn;

use std::sync::Arc;
use tauri::{RunEvent, State};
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

fn main() {
    let vpn_manager = Arc::new(VpnManager::new());
    let vpn_for_exit = vpn_manager.clone();

    let app = tauri::Builder::default()
        .manage(AppState {
            vpn: vpn_manager.clone(),
        })
        .invoke_handler(tauri::generate_handler![
            start_vpn,
            stop_vpn,
            get_vpn_status,
            ping_server
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(move |_app_handle, event| {
        if let RunEvent::Exit = event {
            // Guarantee child process is terminated when app exits
            vpn_for_exit.kill_all_on_exit();
        }
    });
}
