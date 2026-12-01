#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bot;
mod login;
mod panel;
mod settings;

use bot::{Bot, Phase, Snapshot};
use settings::Credentials;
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
    Url, Webview, WebviewUrl, Window, WindowEvent,
};
use tauri_plugin_opener::OpenerExt;

const TITLE: &str = "Admin Collecteur de Dose";
const ADMIN: &str = "admin";
const DASHBOARD: &str = "dashboard";
const CAPTION: &str = "titlebar";
const PANEL: &str = "bot-panel";
const CAPTION_HEIGHT: f64 = 46.0;
const WINDOW_BACKGROUND: Color = Color(17, 14, 12, 255);

fn local_asset(url: &Url, path: &str) -> bool {
    matches!(
        (url.scheme(), url.host_str()),
        ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
    ) && url.path() == path
}

fn ensure_panel(view: &Webview) -> Result<(), String> {
    if view.label() == PANEL
        && view.url().is_ok_and(|url| local_asset(&url, "/bot.html"))
        && view
            .app_handle()
            .get_webview(DASHBOARD)
            .and_then(|dashboard| dashboard.url().ok())
            .is_some_and(|url| panel::on_bot_tab(&url))
    {
        Ok(())
    } else {
        Err("Commande réservée à l’onglet Bot et commandes.".into())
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

fn open_bot_tab(app: &AppHandle) -> Result<(), String> {
    show_window(app, ADMIN)?;
    let view = app
        .get_webview(DASHBOARD)
        .ok_or("Administration indisponible.")?;
    if !view.url().is_ok_and(|url| panel::on_bot_tab(&url)) {
        view.navigate(login::url("/admin?tab=bot"))
            .map_err(|_| "Impossible d’ouvrir Bot et commandes.")?;
    }
    Ok(())
}

#[tauri::command]
fn bot_snapshot(
    view: Webview,
    bot: State<'_, Bot>,
    after: Option<u64>,
) -> Result<Snapshot, String> {
    ensure_panel(&view)?;
    Ok(bot.snapshot_after(after))
}

#[tauri::command]
fn save_bot_config(
    view: Webview,
    bot: State<'_, Bot>,
    credentials: Credentials,
) -> Result<(), String> {
    ensure_panel(&view)?;
    bot.save_credentials(credentials)
}

#[tauri::command]
fn start_bot(view: Webview, bot: State<'_, Bot>) -> Result<(), String> {
    ensure_panel(&view)?;
    bot.start()
}

#[tauri::command]
fn stop_bot(view: Webview, bot: State<'_, Bot>) -> Result<(), String> {
    ensure_panel(&view)?;
    bot.stop();
    Ok(())
}

#[tauri::command]
fn scroll_bot_dashboard(view: Webview, delta: f64) -> Result<(), String> {
    ensure_panel(&view)?;
    if let Some(dashboard) = view.app_handle().get_webview(DASHBOARD) {
        let delta = delta.clamp(-900.0, 900.0);
        if delta.is_finite() {
            let _ = dashboard.eval(format!("window.scrollBy(0,{delta})"));
        }
    }
    Ok(())
}

#[tauri::command]
fn show_bot_tab(view: Webview) -> Result<(), String> {
    if view.label() != CAPTION
        || !view
            .url()
            .is_ok_and(|url| local_asset(&url, "/titlebar.html"))
    {
        return Err("Commande réservée à la barre de fenêtre.".into());
    }
    open_bot_tab(view.app_handle())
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
            .on_navigation(|url| local_asset(url, "/titlebar.html"))
            .on_new_window(|_, _| NewWindowResponse::Deny),
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(size.width, CAPTION_HEIGHT),
    )?;
    let navigation = app.clone();
    let links = app.clone();
    admin.add_child(
        WebviewBuilder::new(DASHBOARD, WebviewUrl::External(login::initial_page()))
            .background_color(WINDOW_BACKGROUND)
            .initialization_script(
                "Object.defineProperty(window,'__COLLECTEUR_BOT_PANEL__',{value:true});",
            )
            .on_navigation(move |url| {
                if !panel::on_bot_tab(url) {
                    panel::hide(&navigation);
                }
                login::navigation(&navigation, url)
            })
            .on_new_window(move |url, _| {
                login::popup(&links, &url);
                NewWindowResponse::Deny
            }),
        LogicalPosition::new(0.0, CAPTION_HEIGHT),
        LogicalSize::new(size.width, size.height - CAPTION_HEIGHT),
    )?;
    let controls = admin.add_child(
        WebviewBuilder::new(PANEL, WebviewUrl::App("bot.html".into()))
            .background_color(Color(25, 21, 17, 255))
            .on_navigation(|url| local_asset(url, "/bot.html"))
            .on_new_window(|_, _| NewWindowResponse::Deny),
        LogicalPosition::new(0.0, CAPTION_HEIGHT),
        LogicalSize::new(1.0, 1.0),
    )?;
    controls.hide()?;
    if visible {
        admin.show()?;
    }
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
    match id {
        "admin" => {
            let _ = open_admin(app);
        }
        "bot" => {
            let _ = open_bot_tab(app);
        }
        "quit" => quit(app),
        _ => {}
    }
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let status = MenuItemBuilder::with_id("status", Phase::Stopped.label())
        .enabled(false)
        .build(app)?;
    let menu = MenuBuilder::new(app)
        .item(&status)
        .separator()
        .text("admin", "Ouvrir l’administration")
        .text("bot", "Bot et commandes")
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
                let phase = current;
                let _ = status.set_text(phase.label());
                let _ = tray.set_tooltip(Some(format!("{TITLE} · {}", phase.label())));
                previous = Some(current);
            }
            thread::sleep(Duration::from_millis(600));
        }
    });
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            login::activate(app, args)
        }))
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            bot_snapshot,
            save_bot_config,
            start_bot,
            stop_bot,
            scroll_bot_dashboard,
            show_bot_tab,
            panel::place_desktop_bot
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
            let configuration = handle.path().app_local_data_dir()?.join("bot.dat");
            let mut candidates = Vec::new();
            if let Ok(exe) = std::env::current_exe() {
                if let Some(directory) = exe.parent() {
                    candidates.push(directory.join(".env.neon.local"));
                    candidates.push(directory.join(".env"));
                }
            }
            if app.config().identifier == "fr.lecollecteurdedose.admin" {
                if let Ok(documents) = handle.path().document_dir() {
                    for folder in [
                        "LeCollecteurDeDose-neon",
                        "LeCollecteurDeDose-refonte",
                        "LeCollecteurDeDose",
                    ] {
                        candidates.push(
                            documents
                                .join("GitHub")
                                .join(folder)
                                .join(".env.neon.local"),
                        );
                    }
                }
            }
            app.manage(Bot::new(
                packaged_runtime(handle)?,
                configuration,
                &preferences,
                candidates,
            ));
            app.manage(AtomicBool::new(false));
            create_windows(
                handle,
                !std::env::args_os().any(|argument| argument == "--tray"),
            )?;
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
        assert!(local_asset(
            &Url::parse("http://tauri.localhost/bot.html").unwrap(),
            "/bot.html"
        ));
        assert!(!local_asset(&login::url("/admin"), "/bot.html"));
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
