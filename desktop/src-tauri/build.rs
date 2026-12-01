fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "bot_snapshot",
            "save_bot_config",
            "start_bot",
            "stop_bot",
            "scroll_bot_dashboard",
            "refresh_admin",
            "check_app_update",
            "app_update_status",
            "install_app_update",
            "cancel_app_update",
            "place_desktop_bot",
        ]),
    ))
    .expect("Tauri application manifest");
}
