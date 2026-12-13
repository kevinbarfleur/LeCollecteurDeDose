fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "bot_snapshot",
            "save_bot_config",
            "close_bot_config",
            "desktop_bot",
            "desktop_bot_start",
            "desktop_bot_stop",
            "desktop_bot_configure",
            "refresh_admin",
            "check_app_update",
            "app_update_status",
            "install_app_update",
            "cancel_app_update",
        ]),
    ))
    .expect("Tauri application manifest");
}
