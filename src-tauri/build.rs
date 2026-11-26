use std::env;
use std::fs;
use std::path::PathBuf;

fn sync_file_if_needed(src: &PathBuf, dst: &PathBuf) {
    if !src.exists() {
        return;
    }
    let should_copy = match (fs::metadata(src), fs::metadata(dst)) {
        (Ok(s), Ok(d)) => s.len() != d.len(),
        (Ok(_), Err(_)) => true,
        _ => false,
    };
    if should_copy {
        if let Some(parent) = dst.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::copy(src, dst);
    }
}

fn stage_runtime_binaries() {
    let Ok(manifest_dir) = env::var("CARGO_MANIFEST_DIR") else {
        return;
    };
    let manifest_path = PathBuf::from(&manifest_dir);
    let root_bin = manifest_path.join("..").join("bin");
    let local_bin = manifest_path.join("bin");

    // Ensure src-tauri/bin always mirrors root bin/
    for file_name in [
        "wintun.dll",
        "sing-box.exe",
        "sing-box-x86_64-pc-windows-msvc.exe",
    ] {
        let root_src = root_bin.join(file_name);
        let local_dst = local_bin.join(file_name);
        sync_file_if_needed(&root_src, &local_dst);
    }

    // Also stage directly into target/<profile>/ (debug or release) next to the compiled executable
    if let Ok(out_dir) = env::var("OUT_DIR") {
        let out_path = PathBuf::from(out_dir);
        // OUT_DIR is target/<profile>/build/<pkg-hash>/out -> 3 levels up is target/<profile>
        if let Some(profile_dir) = out_path
            .parent()
            .and_then(|p| p.parent())
            .and_then(|p| p.parent())
        {
            for file_name in [
                "wintun.dll",
                "sing-box.exe",
                "sing-box-x86_64-pc-windows-msvc.exe",
            ] {
                let src = if local_bin.join(file_name).exists() {
                    local_bin.join(file_name)
                } else {
                    root_bin.join(file_name)
                };
                let dst = profile_dir.join(file_name);
                sync_file_if_needed(&src, &dst);
            }
        }
    }
}

fn main() {
    println!("cargo:rerun-if-changed=../bin/wintun.dll");
    println!("cargo:rerun-if-changed=../bin/sing-box.exe");
    println!("cargo:rerun-if-changed=bin/wintun.dll");
    println!("cargo:rerun-if-changed=bin/sing-box.exe");

    stage_runtime_binaries();

    let mut windows = tauri_build::WindowsAttributes::new();
    windows = windows.app_manifest(include_str!("admin.manifest"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("failed to run tauri build");
}
