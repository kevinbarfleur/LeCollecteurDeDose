#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bot;
mod login;
mod settings;
mod updates;

use bot::{Bot, Phase, Snapshot};
use settings::Credentials;
use std::{
    path::PathBuf,
    sync::atomic::AtomicBool,
    thread,
    time::{Duration, Instant},
};
use tauri::{
    image::Image,
    menu::{IconMenuItemBuilder, MenuBuilder, MenuItemBuilder},
    path::BaseDirectory,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::{Color, NewWindowResponse, WebviewBuilder},
    window::WindowBuilder,
    AppHandle, LogicalPosition, LogicalSize, Manager, PhysicalPosition, PhysicalSize, Rect, State,
    Url, Webview, WebviewUrl, WebviewWindowBuilder, Window, WindowEvent,
};
use tauri_plugin_opener::OpenerExt;

const TITLE: &str = "Admin Collecteur de Dose";
const ADMIN: &str = "admin";
const DASHBOARD: &str = "dashboard";
const CAPTION: &str = "titlebar";
const CONFIG: &str = "bot-config";
const CAPTION_HEIGHT: f64 = 46.0;
const WINDOW_BACKGROUND: Color = Color(17, 14, 12, 255);

fn local_asset(url: &Url, path: &str) -> bool {
    matches!(
        (url.scheme(), url.host_str()),
        ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
    ) && url.path() == path
}

/// The admin's page of the site, in the app's own view: the only page that starts and stops the bot of
/// this PC, from the bot's box of its sidebar and the bot's tab. Its settings are not reachable from
/// there: they are typed in the app's settings window, so that no token passes through the site.
fn ensure_dashboard(view: &Webview) -> Result<(), String> {
    if view.label() == DASHBOARD
        && view
            .url()
            .is_ok_and(|url| login::site_url(&url) && url.path() == "/admin")
    {
        Ok(())
    } else {
        Err("Commande réservée à l’administration.".into())
    }
}

/// The app's settings window (ui/config.html).
fn ensure_config(view: &Webview) -> Result<(), String> {
    if view.label() == CONFIG && view.url().is_ok_and(|url| local_asset(&url, "/config.html")) {
        Ok(())
    } else {
        Err("Commande réservée à la configuration du bot.".into())
    }
}

fn on_bot_tab(url: &Url) -> bool {
    login::site_url(url)
        && url.path() == "/admin"
        && url
            .query_pairs()
            .any(|(key, value)| key == "tab" && value == "bot")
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
    if !view.url().is_ok_and(|url| on_bot_tab(&url)) {
        view.navigate(login::url("/admin?tab=bot"))
            .map_err(|_| "Impossible d’ouvrir Bot et commandes.")?;
    }
    Ok(())
}

// ---- The bot of this PC, for the admin's page ----

/// Its state and what its process said since `after` (the console of this PC).
#[tauri::command]
fn desktop_bot(view: Webview, bot: State<'_, Bot>, after: Option<u64>) -> Result<Snapshot, String> {
    ensure_dashboard(&view)?;
    Ok(bot.snapshot_after(after))
}

#[tauri::command]
fn desktop_bot_start(
    view: Webview,
    bot: State<'_, Bot>,
    updates: State<'_, updates::Updates>,
) -> Result<(), String> {
    ensure_dashboard(&view)?;
    updates.start_bot(&bot, &view.app_handle().state::<AtomicBool>())
}

#[tauri::command]
fn desktop_bot_stop(view: Webview, bot: State<'_, Bot>) -> Result<(), String> {
    ensure_dashboard(&view)?;
    bot.stop();
    Ok(())
}

/// Async on purpose: on Windows, a command that is not blocks the whole app when it creates a window
/// (known issue of `WebviewWindowBuilder::new`).
#[tauri::command]
async fn desktop_bot_configure(view: Webview) -> Result<(), String> {
    ensure_dashboard(&view)?;
    open_config(view.app_handle())
}

// ---- The settings window ----

fn open_config(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(CONFIG) {
        let _ = window.unminimize();
        return window
            .set_focus()
            .map_err(|_| "Impossible d’afficher la configuration.".into());
    }
    let mut builder = WebviewWindowBuilder::new(app, CONFIG, WebviewUrl::App("config.html".into()))
        .title("Configuration du bot")
        .inner_size(560.0, 400.0)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .background_color(WINDOW_BACKGROUND)
        .on_navigation(|url| local_asset(url, "/config.html"));
    // Owned by the admin window: it stays above it and closes with it. Never `parent_raw`: that makes a
    // child, drawn inside the admin window and hidden behind its page.
    #[cfg(windows)]
    if let Some(handle) = app.get_window(ADMIN).and_then(|admin| admin.hwnd().ok()) {
        builder = builder.owner_raw(handle);
    }
    builder
        .center()
        .build()
        .map(|_| ())
        .map_err(|_| "Impossible d’ouvrir la configuration.".into())
}

#[tauri::command]
fn bot_snapshot(view: Webview, bot: State<'_, Bot>) -> Result<Snapshot, String> {
    ensure_config(&view)?;
    Ok(bot.snapshot_after(Some(u64::MAX)))
}

#[tauri::command]
fn save_bot_config(
    view: Webview,
    bot: State<'_, Bot>,
    credentials: Credentials,
) -> Result<(), String> {
    ensure_config(&view)?;
    bot.save_credentials(credentials)
}

#[tauri::command]
fn close_bot_config(view: Webview) -> Result<(), String> {
    ensure_config(&view)?;
    view.window()
        .close()
        .map_err(|_| "Impossible de fermer la configuration.".into())
}

fn ensure_caption(view: &Webview) -> Result<(), String> {
    if view.label() == CAPTION
        && view
            .url()
            .is_ok_and(|url| local_asset(&url, "/titlebar.html"))
    {
        Ok(())
    } else {
        Err("Commande réservée à la barre de fenêtre.".into())
    }
}

#[tauri::command]
fn refresh_admin(view: Webview) -> Result<(), String> {
    ensure_caption(&view)?;
    let dashboard = view
        .app_handle()
        .get_webview(DASHBOARD)
        .ok_or("Administration indisponible.")?;
    if dashboard
        .url()
        .is_ok_and(|url| login::site_url(&url) && url.path() == "/admin")
    {
        dashboard
            .eval("window.dispatchEvent(new Event('collecteur:refresh-admin'))")
            .map_err(|_| "Impossible d’actualiser l’administration.")?;
    }
    Ok(())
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
                // The site tells the app it runs in, and which controls of the bot it offers (2: the
                // commands desktop_bot*, since 0.4.18; before, a panel laid over the page).
                "Object.defineProperties(window,{__COLLECTEUR_BOT_PANEL__:{value:true},__COLLECTEUR_BOT_CONTROLS__:{value:2},__COLLECTEUR_REFRESH_IN_TITLEBAR__:{value:true}});",
            )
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
    if !app
        .state::<updates::Updates>()
        .begin_quit(&app.state::<AtomicBool>())
    {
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
        "bot-toggle" => toggle_bot_from_tray(app),
        "quit" => quit(app),
        _ => {}
    }
}

fn toggle_bot_from_tray(app: &AppHandle) {
    let bot = app.state::<Bot>();
    let (phase, running) = bot.status();
    if phase == Phase::Stopping {
        return;
    }
    if running {
        bot.stop();
    } else if let Err(message) = app
        .state::<updates::Updates>()
        .start_bot(&bot, &app.state::<AtomicBool>())
    {
        if let Some(tray) = app.tray_by_id("collecteur") {
            let _ = tray.set_tooltip(Some(format!("{TITLE} · {message}")));
        }
    }
}

fn tray_bot_action(phase: Phase, running: bool) -> (&'static str, bool) {
    if phase == Phase::Stopping {
        ("Arrêt en cours…", false)
    } else if running {
        ("Arrêter le bot", true)
    } else {
        ("Démarrer le bot", true)
    }
}

fn tray_quit_label(running: bool) -> &'static str {
    if running {
        "Quitter et arrêter le bot"
    } else {
        "Quitter l’application"
    }
}

fn tray_status_icon(phase: Phase) -> Image<'static> {
    let color = match phase {
        Phase::Online => [108, 190, 126],
        Phase::Starting | Phase::Reconnecting | Phase::Stopping => [227, 170, 90],
        Phase::Failed => [228, 113, 108],
        Phase::Stopped => [158, 148, 138],
    };
    let mut rgba = vec![0; 16 * 16 * 4];
    for (i, pixel) in rgba.chunks_exact_mut(4).enumerate() {
        let distance = (i as f32 % 16.0 - 7.5).hypot((i / 16) as f32 - 7.5);
        if distance < 6.0 {
            pixel[..3].copy_from_slice(if distance < 4.85 {
                &color
            } else {
                &[47, 40, 34]
            });
            pixel[3] = ((6.0 - distance).min(1.0) * 255.0) as u8;
        }
    }
    Image::new_owned(rgba, 16, 16)
}

fn blend_pixel(pixel: &mut [u8], color: [u8; 3], coverage: f32) {
    let coverage = coverage.clamp(0.0, 1.0);
    if coverage == 0.0 {
        return;
    }
    let background = f32::from(pixel[3]) / 255.0 * (1.0 - coverage);
    let alpha = coverage + background;
    for (channel, foreground) in pixel[..3].iter_mut().zip(color) {
        *channel = ((f32::from(foreground) * coverage + f32::from(*channel) * background) / alpha)
            .round() as u8;
    }
    pixel[3] = (alpha * 255.0).round() as u8;
}

fn tray_online_icon(bear: &Image<'_>) -> Image<'static> {
    let width = bear.width();
    let height = bear.height();
    let size = width.min(height) as f32;
    let center_x = width as f32 - size * 0.20;
    let center_y = size * 0.20;
    let radius = size * 0.14;
    let outline = radius + (size * 0.048).max(0.75);
    let mut rgba = bear.rgba().to_vec();
    for (index, pixel) in rgba.chunks_exact_mut(4).enumerate() {
        let x = (index % width as usize) as f32 + 0.5;
        let y = (index / width as usize) as f32 + 0.5;
        let distance = (x - center_x).hypot(y - center_y);
        blend_pixel(pixel, [18, 33, 25], outline + 0.5 - distance);
        blend_pixel(pixel, [91, 225, 133], radius + 0.5 - distance);
    }
    Image::new_owned(rgba, width, height)
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let (phase, running) = app.state::<Bot>().status();
    let text = format!("Bot Twitch · {}", phase.label());
    let status = IconMenuItemBuilder::with_id("bot", &text)
        .icon(tray_status_icon(phase))
        .build(app)?;
    let (action, enabled) = tray_bot_action(phase, running);
    let toggle = MenuItemBuilder::with_id("bot-toggle", action)
        .enabled(enabled)
        .build(app)?;
    let quit = MenuItemBuilder::with_id("quit", tray_quit_label(running)).build(app)?;
    let menu = MenuBuilder::new(app)
        .item(&status)
        .item(&toggle)
        .separator()
        .text("admin", "Ouvrir l’administration")
        .separator()
        .item(&quit)
        .build()?;
    let bear = app
        .default_window_icon()
        .cloned()
        .expect("bundled bear icon")
        .to_owned();
    let online_bear = tray_online_icon(&bear);
    let icon = if phase == Phase::Online {
        &online_bear
    } else {
        &bear
    };
    let tray = TrayIconBuilder::with_id("collecteur")
        .icon(icon.clone())
        .tooltip(format!("{TITLE} · {text}"))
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
        let mut previous = (phase, running);
        loop {
            let current = app.state::<Bot>().status();
            let (phase, running) = current;
            if phase != previous.0 {
                let text = format!("Bot Twitch · {}", phase.label());
                let _ = status.set_text(&text);
                let _ = status.set_icon(Some(tray_status_icon(phase)));
                let _ = tray.set_tooltip(Some(format!("{TITLE} · {text}")));
                if phase == Phase::Online || previous.0 == Phase::Online {
                    let icon = if phase == Phase::Online {
                        &online_bear
                    } else {
                        &bear
                    };
                    let _ = tray.set_icon(Some(icon.clone()));
                }
            }
            let action = tray_bot_action(phase, running);
            if action != tray_bot_action(previous.0, previous.1) {
                let _ = toggle.set_text(action.0);
                let _ = toggle.set_enabled(action.1);
            }
            if running != previous.1 {
                let _ = quit.set_text(tray_quit_label(running));
            }
            previous = current;
            thread::sleep(Duration::from_millis(200));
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
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Updates::default())
        .invoke_handler(tauri::generate_handler![
            bot_snapshot,
            save_bot_config,
            close_bot_config,
            desktop_bot,
            desktop_bot_start,
            desktop_bot_stop,
            desktop_bot_configure,
            refresh_admin,
            updates::check_app_update,
            updates::app_update_status,
            updates::install_app_update,
            updates::cancel_app_update
        ])
        .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
        .on_window_event(|window, event| match event {
            // The admin window hides (the app stays in the tray); the settings window closes.
            WindowEvent::CloseRequested { api, .. } if window.label() == ADMIN => {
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
    fn tray_quit_label_depends_on_the_process() {
        assert_eq!(tray_quit_label(false), "Quitter l’application");
        assert_eq!(tray_quit_label(true), "Quitter et arrêter le bot");
        assert_eq!(Phase::Online.label(), "En ligne");
        assert_ne!(
            tray_status_icon(Phase::Online).rgba(),
            tray_status_icon(Phase::Stopped).rgba()
        );
    }

    #[test]
    fn tray_bot_action_tracks_the_process_and_disables_during_shutdown() {
        assert_eq!(
            tray_bot_action(Phase::Stopped, false),
            ("Démarrer le bot", true)
        );
        assert_eq!(
            tray_bot_action(Phase::Failed, false),
            ("Démarrer le bot", true)
        );
        for phase in [Phase::Starting, Phase::Online, Phase::Reconnecting] {
            assert_eq!(tray_bot_action(phase, true), ("Arrêter le bot", true));
        }
        assert_eq!(
            tray_bot_action(Phase::Stopping, true),
            ("Arrêt en cours…", false)
        );
    }

    #[test]
    fn tray_online_badge_stays_in_the_upper_right_at_small_sizes() {
        for size in [16usize, 20, 32] {
            let bear = Image::new_owned(vec![0; size * size * 4], size as u32, size as u32);
            let online = tray_online_icon(&bear);
            let pixel = |x, y| (y * size + x) * 4;
            let center = pixel(size * 4 / 5, size / 5);
            assert_eq!(&online.rgba()[center..center + 4], &[91, 225, 133, 255]);
            assert_eq!(&online.rgba()[..4], &bear.rgba()[..4]);
            assert_eq!(
                &online.rgba()[pixel(size / 2, size / 2)..],
                &bear.rgba()[pixel(size / 2, size / 2)..]
            );
        }
    }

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
            &Url::parse("https://collecteur.lesdoseurs.com.example.org").unwrap()
        ));
        assert!(!login::site_url(
            &Url::parse("https://user@collecteur.lesdoseurs.com").unwrap()
        ));
        assert!(!login::site_url(
            &Url::parse("https://collecteur.lesdoseurs.com:8443").unwrap()
        ));
    }
}
