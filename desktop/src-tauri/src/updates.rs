use crate::{bot::Bot, ensure_caption};
use serde::Serialize;
use std::{
    mem,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex, MutexGuard,
    },
    time::Duration,
};
use tauri::{AppHandle, Manager, State, Webview};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
enum Phase {
    #[default]
    Idle,
    Checking,
    Available(Option<&'static str>),
    Downloading(Option<u8>),
    Waiting(Vec<u8>),
    Installing,
}

#[derive(Default)]
struct Pending {
    update: Option<Update>,
    phase: Phase,
}

#[derive(Serialize)]
pub struct Status {
    phase: &'static str,
    version: Option<String>,
    percent: Option<u8>,
    error: Option<&'static str>,
}

impl Pending {
    fn status(&self) -> Status {
        let (phase, percent, error) = match self.phase {
            Phase::Idle | Phase::Checking => ("idle", None, None),
            Phase::Available(error) => ("available", None, error),
            Phase::Downloading(percent) => ("downloading", percent, None),
            Phase::Waiting(_) => ("waiting", None, None),
            Phase::Installing => ("installing", None, None),
        };
        Status {
            phase,
            version: self.update.as_ref().map(|update| update.version.clone()),
            percent,
            error,
        }
    }
}

#[derive(Default)]
pub struct Updates(Mutex<Pending>);

impl Updates {
    fn lock(&self) -> MutexGuard<'_, Pending> {
        self.0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn start_bot(&self, bot: &Bot, quitting: &AtomicBool) -> Result<(), String> {
        let state = self.lock();
        if quitting.load(Ordering::Relaxed) || matches!(state.phase, Phase::Installing) {
            return Err("L’application est en cours de fermeture.".into());
        }
        bot.start()
    }

    pub fn begin_quit(&self, quitting: &AtomicBool) -> bool {
        let state = self.lock();
        !matches!(state.phase, Phase::Installing) && !quitting.swap(true, Ordering::Relaxed)
    }
}

#[tauri::command]
pub async fn check_app_update(view: Webview, app: AppHandle) -> Result<Status, String> {
    ensure_caption(&view)?;
    let updates = app.state::<Updates>();
    {
        let mut state = updates.lock();
        if !matches!(state.phase, Phase::Idle | Phase::Available(_)) {
            return Ok(state.status());
        }
        state.phase = Phase::Checking;
    }

    let result = match app
        .updater_builder()
        .timeout(Duration::from_secs(15))
        .build()
    {
        Ok(updater) => updater.check().await,
        Err(error) => Err(error),
    };
    let mut state = updates.lock();
    match result {
        Ok(update) => {
            state.update = update.map(|mut update| {
                update.timeout = Some(Duration::from_secs(180));
                update
            });
        }
        Err(error) => eprintln!("Recherche de mise à jour : {error}"),
    }
    state.phase = match state.update {
        Some(_) => Phase::Available(None),
        None => Phase::Idle,
    };
    Ok(state.status())
}

#[tauri::command]
pub fn app_update_status(view: Webview, updates: State<'_, Updates>) -> Result<Status, String> {
    ensure_caption(&view)?;
    Ok(updates.lock().status())
}

#[tauri::command]
pub fn install_app_update(view: Webview, app: AppHandle) -> Result<Status, String> {
    ensure_caption(&view)?;
    let status = {
        let updates = app.state::<Updates>();
        let mut state = updates.lock();
        if !matches!(state.phase, Phase::Available(_))
            || app.state::<AtomicBool>().load(Ordering::Relaxed)
        {
            return Ok(state.status());
        }
        let Some(update) = state.update.clone() else {
            return Ok(state.status());
        };
        state.phase = Phase::Downloading(None);
        let worker = app.clone();
        tauri::async_runtime::spawn(async move { download_and_install(worker, update).await });
        state.status()
    };
    Ok(status)
}

#[tauri::command]
pub fn cancel_app_update(view: Webview, updates: State<'_, Updates>) -> Result<Status, String> {
    ensure_caption(&view)?;
    let mut state = updates.lock();
    if matches!(state.phase, Phase::Waiting(_)) {
        state.phase = Phase::Available(None);
    }
    Ok(state.status())
}

async fn download_and_install(app: AppHandle, update: Update) {
    let updates = app.state::<Updates>();
    let mut received = 0u64;
    let result = update
        .download(
            |size, total| {
                received = received.saturating_add(size as u64);
                let percent = total
                    .filter(|total| *total > 0)
                    .map(|total| (received.saturating_mul(100) / total).min(100) as u8);
                let mut state = updates.lock();
                state.phase = Phase::Downloading(percent);
            },
            || {},
        )
        .await;

    match result {
        Ok(bytes) => updates.lock().phase = Phase::Waiting(bytes),
        Err(error) => {
            eprintln!("Téléchargement de la mise à jour : {error}");
            updates.lock().phase = Phase::Available(Some("Téléchargement impossible"));
            return;
        }
    }

    let (update, installer) = loop {
        {
            let mut state = updates.lock();
            if !matches!(state.phase, Phase::Waiting(_))
                || app.state::<AtomicBool>().load(Ordering::Relaxed)
            {
                return;
            }
            // Serialize this check with bot starts so no process can launch before the installer.
            if !app.state::<Bot>().status().1 {
                let Some(update) = state.update.clone() else {
                    return;
                };
                if let Phase::Waiting(bytes) = mem::replace(&mut state.phase, Phase::Installing) {
                    break (update, bytes);
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    };

    // On Windows, the updater exits this process and the installer relaunches the app.
    if let Err(error) = update.install(installer) {
        eprintln!("Installation de la mise à jour : {error}");
        updates.lock().phase = Phase::Available(Some("Installation impossible"));
    }
}
