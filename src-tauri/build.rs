fn main() {
    println!("cargo:rerun-if-changed=embedded/wintun.dll");
    println!("cargo:rerun-if-changed=embedded/sing-box.exe");

    let mut windows = tauri_build::WindowsAttributes::new();
    windows = windows.app_manifest(include_str!("admin.manifest"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("failed to run tauri build");
}
