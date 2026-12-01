fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "bot_snapshot",
            "choose_bot_config",
            "start_bot",
            "stop_bot",
            "show_admin",
            "show_bot_console",
        ]),
    ))
    .expect("Tauri application manifest");
}
