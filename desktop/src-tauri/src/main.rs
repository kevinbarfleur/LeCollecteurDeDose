#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bot;
mod login;

use bot::{Bot, Phase, Snapshot};
use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{Duration, Instant},
};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    path::BaseDirectory,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::{Color, NewWindowResponse, WebviewBuilder},
    window::WindowBuilder,
    AppHandle, LogicalPosition, LogicalSize, Manager, PhysicalPosition, PhysicalSize, Rect, State,
    Url, Webview, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
};
use tauri_plugin_opener::OpenerExt;

const TITLE: &str = "Admin Collecteur de Dose";
const ADMIN: &str = "admin";
const DASHBOARD: &str = "dashboard";
const CAPTION: &str = "titlebar";
const CONSOLE: &str = "bot-console";
const CAPTION_HEIGHT: f64 = 46.0;
const WINDOW_BACKGROUND: Color = Color(17, 14, 12, 255);

fn local_console(url: &Url) -> bool {
    matches!(
        (url.scheme(), url.host_str()),
        ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
    )
}

fn ensure_console(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == CONSOLE && window.url().is_ok_and(|url| local_console(&url)) {
        Ok(())
    } else {
        Err("Commande réservée à la console locale du bot.".into())
    }
}

fn show_window(app: &AppHandle, label: &str) -> Result<(), String> {
    let window = app.get_window(label).ok_or("Fenêtre indisponible.")?;
    window
        .show()
        .map_err(|_| "Impossible d’afficher la fenêtre.")?;
    window
        .unminimize()
        .map_err(|_| "Impossible de restaurer la fenêtre.")?;
    window
        .set_focus()
        .map_err(|_| "Impossible d’activer la fenêtre.".into())
}

fn open_admin(app: &AppHandle) -> Result<(), String> {
    show_window(app, ADMIN)?;
    let view = app
        .get_webview(DASHBOARD)
        .ok_or("Administration indisponible.")?;
    if !view
        .url()
        .is_ok_and(|url| login::site_url(&url) && url.path() == "/admin")
    {
        view.navigate(login::url("/admin"))
            .map_err(|_| "Impossible d’ouvrir l’administration.")?;
    }
    Ok(())
}

#[tauri::command]
fn bot_snapshot(window: WebviewWindow, bot: State<'_, Bot>) -> Result<Snapshot, String> {
    ensure_console(&window)?;
    Ok(bot.snapshot())
}

#[tauri::command]
async fn choose_bot_config(window: WebviewWindow) -> Result<(), String> {
    ensure_console(&window)?;
    tauri::async_runtime::spawn_blocking(move || {
        let bot = window.state::<Bot>();
        let mut picker = rfd::FileDialog::new()
            .set_parent(&window)
            .set_title("Choisir le fichier .env du bot Twitch");
        if let Some(directory) = bot.configuration_folder() {
            picker = picker.set_directory(directory);
        }
        let Some(file) = picker.pick_file() else {
            return Ok(());
        };
        bot.set_configuration(file)
    })
    .await
    .map_err(|_| "Impossible d’ouvrir le sélecteur de fichier.")?
}

#[tauri::command]
fn start_bot(window: WebviewWindow, bot: State<'_, Bot>) -> Result<(), String> {
    ensure_console(&window)?;
    bot.start()
}

#[tauri::command]
fn stop_bot(window: WebviewWindow, bot: State<'_, Bot>) -> Result<(), String> {
    ensure_console(&window)?;
    bot.stop();
    Ok(())
}

#[tauri::command]
fn show_admin(window: WebviewWindow) -> Result<(), String> {
    ensure_console(&window)?;
    open_admin(window.app_handle())
}

#[tauri::command]
fn show_bot_console(view: Webview) -> Result<(), String> {
    if view.label() != CAPTION || !view.url().is_ok_and(|url| local_console(&url)) {
        return Err("Commande réservée à la barre de fenêtre.".into());
    }
    show_window(view.app_handle(), CONSOLE)
}

fn packaged_runtime(app: &AppHandle) -> tauri::Result<PathBuf> {
    let path = app.path().resolve("bot-runtime", BaseDirectory::Resource)?;
    #[cfg(debug_assertions)]
    if !path.join("node.exe").is_file() {
        return Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("runtime"));
    }
    Ok(path)
}

fn open_external(app: &AppHandle, url: &Url) {
    if login::safe_https(url) {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

fn create_windows(app: &AppHandle, visible: bool) -> tauri::Result<()> {
    let admin = WindowBuilder::new(app, ADMIN)
        .title(TITLE)
        .decorations(false)
        .background_color(WINDOW_BACKGROUND)
        .inner_size(1340.0, 900.0)
        .min_inner_size(720.0, 570.0)
        .center()
        .visible(false)
        .build()?;
    let size = admin.inner_size()?.to_logical::<f64>(admin.scale_factor()?);
    admin.add_child(
        WebviewBuilder::new(CAPTION, WebviewUrl::App("titlebar.html".into()))
            .background_color(WINDOW_BACKGROUND)
            .on_navigation(local_console)
            .on_new_window(|_, _| NewWindowResponse::Deny),
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(size.width, CAPTION_HEIGHT),
    )?;
    let navigation = app.clone();
    let links = app.clone();
    admin.add_child(
        WebviewBuilder::new(DASHBOARD, WebviewUrl::External(login::url("/admin")))
            .background_color(WINDOW_BACKGROUND)
            .on_navigation(move |url| login::navigation(&navigation, url))
            .on_new_window(move |url, _| {
                login::popup(&links, &url);
                NewWindowResponse::Deny
            }),
        LogicalPosition::new(0.0, CAPTION_HEIGHT),
        LogicalSize::new(size.width, size.height - CAPTION_HEIGHT),
    )?;
    if visible {
        admin.show()?;
    }

    WebviewWindowBuilder::new(app, CONSOLE, WebviewUrl::App("index.html".into()))
        .title("Bot Twitch · Admin Collecteur de Dose")
        .decorations(false)
        .background_color(WINDOW_BACKGROUND)
        .inner_size(670.0, 600.0)
        .min_inner_size(400.0, 460.0)
        .center()
        .visible(false)
        .on_navigation(local_console)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .build()?;

    Ok(())
}

fn resize_dashboard(window: &Window, size: PhysicalSize<u32>, scale: f64) {
    let height = ((CAPTION_HEIGHT * scale).round() as u32).min(size.height);
    if let Some(caption) = window.get_webview(CAPTION) {
        let _ = caption.set_bounds(Rect {
            position: PhysicalPosition::new(0, 0).into(),
            size: PhysicalSize::new(size.width, height).into(),
        });
    }
    if let Some(view) = window.get_webview(DASHBOARD) {
        let _ = view.set_bounds(Rect {
            position: PhysicalPosition::new(0, height as i32).into(),
            size: PhysicalSize::new(size.width, size.height - height).into(),
        });
    }
}

fn quit(app: &AppHandle) {
    if app.state::<AtomicBool>().swap(true, Ordering::Relaxed) {
        return;
    }
    app.state::<Bot>().stop();
    let app = app.clone();
    thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(6);
        while app.state::<Bot>().snapshot().running && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(100));
        }
        app.exit(0);
    });
}

fn handle_menu(app: &AppHandle, id: &str) {
    let bot = app.state::<Bot>();
    match id {
        "admin" => {
            let _ = open_admin(app);
        }
        "console" => {
            let _ = show_window(app, CONSOLE);
        }
        "start" => {
            if let Err(error) = bot.start() {
                bot.note_error(error);
                let _ = show_window(app, CONSOLE);
            }
        }
        "stop" => bot.stop(),
        "quit" => quit(app),
        _ => {}
    }
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let status = MenuItemBuilder::with_id("status", Phase::Stopped.label())
        .enabled(false)
        .build(app)?;
    let start = MenuItemBuilder::with_id("start", "Démarrer le bot").build(app)?;
    let stop = MenuItemBuilder::with_id("stop", "Arrêter le bot")
        .enabled(false)
        .build(app)?;
    let menu = MenuBuilder::new(app)
        .item(&status)
        .separator()
        .text("admin", "Ouvrir l’administration")
        .text("console", "Console du bot")
        .separator()
        .items(&[&start, &stop])
        .separator()
        .text("quit", "Quitter et arrêter le bot")
        .build()?;
    let icon = app
        .default_window_icon()
        .cloned()
        .expect("bundled bear icon");
    let tray = TrayIconBuilder::with_id("collecteur")
        .icon(icon)
        .tooltip(TITLE)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                let _ = show_window(tray.app_handle(), ADMIN);
            }
        })
        .build(app)?;

    let app = app.clone();
    thread::spawn(move || {
        let mut previous = None;
        loop {
            let current = app.state::<Bot>().status();
            if previous != Some(current) {
                let (phase, running, configured) = current;
                let _ = status.set_text(phase.label());
                let _ = tray.set_tooltip(Some(format!("{TITLE} · {}", phase.label())));
                let _ = start.set_enabled(configured && !running);
                let _ = stop.set_enabled(running && phase != Phase::Stopping);
                previous = Some(current);
            }
            thread::sleep(Duration::from_millis(600));
        }
    });
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            let _ = show_window(app, ADMIN);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .invoke_handler(tauri::generate_handler![
            bot_snapshot,
            choose_bot_config,
            start_bot,
            stop_bot,
            show_admin,
            show_bot_console
        ])
        .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            WindowEvent::Resized(size) if window.label() == ADMIN => {
                if let Ok(scale) = window.scale_factor() {
                    resize_dashboard(window, *size, scale);
                }
            }
            WindowEvent::ScaleFactorChanged {
                scale_factor,
                new_inner_size,
                ..
            } if window.label() == ADMIN => {
                resize_dashboard(window, *new_inner_size, *scale_factor);
            }
            _ => {}
        })
        .setup(|app| {
            let handle = app.handle();
            let preferences = handle.path().app_config_dir()?.join("bot-settings.json");
            app.manage(Bot::new(packaged_runtime(handle)?, preferences));
            app.manage(AtomicBool::new(false));
            create_windows(
                handle,
                !std::env::args_os().any(|argument| argument == "--tray"),
            )?;
            login::listen(handle);
            create_tray(handle)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Démarrage d’Admin Collecteur de Dose");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn native_console_and_remote_admin_have_different_origins() {
        assert!(local_console(
            &Url::parse("http://tauri.localhost/index.html").unwrap()
        ));
        assert!(!local_console(&login::url("/admin")));
        assert!(login::site_url(&login::url("/admin")));
        assert!(!login::site_url(
            &Url::parse("https://id.twitch.tv/oauth2/authorize").unwrap()
        ));
        assert!(!login::site_url(
            &Url::parse("https://le-collecteur-de-dose.vercel.app.example.org").unwrap()
        ));
        assert!(!login::site_url(
            &Url::parse("https://user@le-collecteur-de-dose.vercel.app").unwrap()
        ));
        assert!(!login::site_url(
            &Url::parse("https://le-collecteur-de-dose.vercel.app:8443").unwrap()
        ));
    }
}
