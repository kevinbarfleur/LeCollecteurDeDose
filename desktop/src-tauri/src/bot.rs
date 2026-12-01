use serde::Serialize;
use std::{
    collections::VecDeque,
    fs,
    io::{BufRead, BufReader, Read},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex, MutexGuard},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const LOG_LIMIT: usize = 100;
const GRACE_PERIOD: Duration = Duration::from_secs(5);
const CONFIG_LIMIT: u64 = 64 * 1024;

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Stopped,
    Starting,
    Online,
    Reconnecting,
    Stopping,
    Failed,
}

impl Phase {
    pub fn label(self) -> &'static str {
        match self {
            Self::Stopped => "Bot arrêté",
            Self::Starting => "Connexion à Twitch",
            Self::Online => "En ligne sur Twitch",
            Self::Reconnecting => "Reconnexion à Twitch",
            Self::Stopping => "Arrêt en cours",
            Self::Failed => "Bot hors ligne",
        }
    }
}

#[derive(Clone, Serialize)]
pub struct LogEntry {
    id: u64,
    at: u64,
    level: &'static str,
    message: String,
}

#[derive(Serialize)]
pub struct Snapshot {
    pub phase: Phase,
    pub configuration: Option<String>,
    pub running: bool,
    logs: Vec<LogEntry>,
}

#[derive(Serialize, serde::Deserialize)]
struct Configuration {
    file: PathBuf,
}

struct State {
    child: Option<Child>,
    deadline: Option<Instant>,
    configuration: Option<PathBuf>,
    phase: Phase,
    run: u64,
    sequence: u64,
    logs: VecDeque<LogEntry>,
}

impl State {
    fn log(&mut self, level: &'static str, message: impl Into<String>) {
        self.sequence += 1;
        if self.logs.len() == LOG_LIMIT {
            self.logs.pop_front();
        }
        let at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;
        self.logs.push_back(LogEntry {
            id: self.sequence,
            at,
            level,
            message: message.into(),
        });
    }

    fn poll(&mut self) {
        let Some(child) = self.child.as_mut() else {
            return;
        };
        if self
            .deadline
            .is_some_and(|deadline| Instant::now() >= deadline)
        {
            let _ = child.kill();
            self.deadline = None;
        }
        match child.try_wait() {
            Ok(Some(exit)) => {
                self.child = None;
                self.deadline = None;
                if self.phase == Phase::Stopping || exit.success() {
                    self.phase = Phase::Stopped;
                    self.log("info", "Bot arrêté.");
                } else {
                    self.phase = Phase::Failed;
                    self.log("error", "Le processus du bot s’est arrêté.");
                }
            }
            Err(_) if self.phase != Phase::Failed => {
                self.phase = Phase::Failed;
                self.log("error", "Impossible de lire l’état du processus.");
            }
            _ => {}
        }
    }

    fn accept_line(&mut self, run: u64, level: &'static str, line: &str) {
        if self.run != run {
            return;
        }
        let line = line.trim();
        if line.is_empty() || contains_credentials(line) {
            return;
        }
        if let Some(connection) = line.strip_prefix("Twitch chat connected: ") {
            if self.child.is_some() && self.phase != Phase::Stopping {
                self.phase = Phase::Online;
                self.log("info", format!("Chat Twitch connecté · {connection}"));
            }
        } else if line.starts_with("Twitch chat disconnected:") {
            if self.child.is_some() && self.phase != Phase::Stopping {
                self.phase = Phase::Reconnecting;
                self.log(
                    "warning",
                    "Connexion Twitch interrompue. Reconnexion en cours.",
                );
            }
        } else if line.starts_with("Private rehearsal enabled:") {
            self.log("info", "Répétition privée activée.");
        } else {
            self.log(level, line.chars().take(360).collect::<String>());
        }
    }
}

fn contains_credentials(line: &str) -> bool {
    let line = line.to_ascii_lowercase();
    [
        "postgres://",
        "postgresql://",
        "oauth:",
        "bearer ",
        "client_secret=",
        "password=",
    ]
    .iter()
    .any(|secret| line.contains(secret))
}

fn lock(state: &Mutex<State>) -> MutexGuard<'_, State> {
    state
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub struct Bot {
    runtime: PathBuf,
    preferences: PathBuf,
    state: Arc<Mutex<State>>,
}

impl Bot {
    pub fn new(runtime: PathBuf, preferences: PathBuf) -> Self {
        let configuration = fs::read(&preferences)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Configuration>(&bytes).ok())
            .map(|config| config.file)
            .filter(|file| file.is_file());
        Self {
            runtime,
            preferences,
            state: Arc::new(Mutex::new(State {
                child: None,
                deadline: None,
                configuration,
                phase: Phase::Stopped,
                run: 0,
                sequence: 0,
                logs: VecDeque::new(),
            })),
        }
    }

    pub fn status(&self) -> (Phase, bool, bool) {
        let mut state = lock(&self.state);
        state.poll();
        (
            state.phase,
            state.child.is_some(),
            state.configuration.is_some(),
        )
    }

    pub fn snapshot(&self) -> Snapshot {
        let mut state = lock(&self.state);
        state.poll();
        Snapshot {
            phase: state.phase,
            configuration: state
                .configuration
                .as_deref()
                .and_then(Path::file_name)
                .map(|name| name.to_string_lossy().into_owned()),
            running: state.child.is_some(),
            logs: state.logs.iter().cloned().collect(),
        }
    }

    pub fn configuration_folder(&self) -> Option<PathBuf> {
        lock(&self.state)
            .configuration
            .as_deref()
            .and_then(Path::parent)
            .map(Path::to_path_buf)
    }

    pub fn set_configuration(&self, file: PathBuf) -> Result<(), String> {
        let mut state = lock(&self.state);
        state.poll();
        if state.child.is_some() {
            return Err("Arrête le bot avant de changer sa configuration.".into());
        }
        let file = fs::canonicalize(file).map_err(|_| "Fichier de configuration introuvable.")?;
        let valid =
            fs::metadata(&file).is_ok_and(|meta| meta.is_file() && meta.len() <= CONFIG_LIMIT);
        if !valid {
            return Err("Sélectionne un fichier .env de configuration du bot.".into());
        }

        let directory = self
            .preferences
            .parent()
            .ok_or("Dossier des réglages indisponible.")?;
        fs::create_dir_all(directory)
            .map_err(|_| "Impossible d’ouvrir le dossier des réglages.")?;
        let pending = self.preferences.with_extension("tmp");
        let body = serde_json::to_vec(&Configuration { file: file.clone() })
            .map_err(|_| "Impossible de préparer les réglages.")?;
        fs::write(&pending, body).map_err(|_| "Impossible d’écrire les réglages.")?;
        fs::rename(&pending, &self.preferences)
            .map_err(|_| "Impossible d’enregistrer les réglages.")?;
        state.configuration = Some(file);
        state.log("info", "Configuration locale sélectionnée.");
        Ok(())
    }

    pub fn note_error(&self, message: String) {
        lock(&self.state).log("error", message);
    }

    pub fn start(&self) -> Result<(), String> {
        let mut state = lock(&self.state);
        state.poll();
        if state.child.is_some() {
            return if state.phase == Phase::Stopping {
                Err("Le bot est en cours d’arrêt.".into())
            } else {
                Ok(())
            };
        }
        let config = state
            .configuration
            .as_ref()
            .filter(|file| file.is_file())
            .ok_or("Choisis un fichier de configuration du bot.")?;
        let executable = self.runtime.join("node.exe");
        let entry = self.runtime.join("start-bot.mjs");
        if !executable.is_file() || !entry.is_file() {
            return Err("Le runtime du bot est introuvable dans l’installation.".into());
        }
        let mut command = Command::new(executable);
        command
            .arg(entry)
            .arg(config)
            .current_dir(&self.runtime)
            .env_remove("NODE_OPTIONS")
            .env_remove("NODE_PATH")
            .env_remove("NODE_PG_FORCE_NATIVE")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = command
            .spawn()
            .map_err(|_| "Impossible de démarrer le bot local.")?;
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        state.run += 1;
        let run = state.run;
        state.child = Some(child);
        state.phase = Phase::Starting;
        state.deadline = None;
        state.log("info", "Démarrage du bot local.");

        for (reader, level) in [
            (
                stdout.map(|pipe| Box::new(pipe) as Box<dyn Read + Send>),
                "info",
            ),
            (
                stderr.map(|pipe| Box::new(pipe) as Box<dyn Read + Send>),
                "warning",
            ),
        ] {
            if let Some(reader) = reader {
                let state = Arc::clone(&self.state);
                thread::spawn(move || {
                    for line in BufReader::new(reader).lines().map_while(Result::ok) {
                        lock(&state).accept_line(run, level, &line);
                    }
                });
            }
        }
        Ok(())
    }

    pub fn stop(&self) {
        let mut state = lock(&self.state);
        state.poll();
        if state.phase == Phase::Stopping {
            return;
        }
        if let Some(child) = state.child.as_mut() {
            // Le lanceur Node traite la fermeture de stdin comme une demande d’arrêt.
            drop(child.stdin.take());
            state.phase = Phase::Stopping;
            state.deadline = Some(Instant::now() + GRACE_PERIOD);
            state.log("info", "Arrêt du bot demandé.");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(windows)]
    fn a_local_runner_is_unique_and_stops_when_its_input_closes() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "collecteur-bot-test-{}-{nonce}",
            std::process::id()
        ));
        fs::create_dir(&directory).unwrap();
        let runtime = Path::new(env!("CARGO_MANIFEST_DIR")).join("runtime/node.exe");
        let binary = directory.join("node.exe");
        if fs::hard_link(&runtime, &binary).is_err() {
            fs::copy(&runtime, &binary).unwrap();
        }
        let entry = directory.join("start-bot.mjs");
        fs::write(&entry, r#"
          console.log('Twitch chat connected: compte_fictif joined #chaine_fictive');
          process.stdin.on('end', () => { console.log('Fin propre de la fixture.'); process.exit(0); });
          process.stdin.resume();
          setTimeout(() => process.exit(4), 12_000).unref();
        "#).unwrap();
        let file = directory.join("fixture.env");
        fs::write(&file, "").unwrap();
        let preferences = directory.join("settings.json");
        let bot = Bot::new(directory.clone(), preferences.clone());
        bot.set_configuration(file.clone()).unwrap();
        bot.start().unwrap();
        let pid = lock(&bot.state).child.as_ref().unwrap().id();
        bot.start().unwrap();
        assert_eq!(lock(&bot.state).child.as_ref().unwrap().id(), pid);

        fn wait_for(bot: &Bot, check: impl Fn(&Snapshot) -> bool) {
            let deadline = Instant::now() + Duration::from_secs(8);
            while Instant::now() < deadline {
                if check(&bot.snapshot()) {
                    return;
                }
                thread::sleep(Duration::from_millis(25));
            }
            panic!("État du bot de test non atteint");
        }

        wait_for(&bot, |snapshot| snapshot.phase == Phase::Online);
        bot.stop();
        wait_for(&bot, |snapshot| {
            snapshot.phase == Phase::Stopped
                && !snapshot.running
                && snapshot
                    .logs
                    .iter()
                    .any(|entry| entry.message == "Fin propre de la fixture.")
        });
        for path in [binary, entry, file, preferences] {
            fs::remove_file(path).unwrap();
        }
        fs::remove_dir(directory).unwrap();
    }

    #[test]
    fn credentials_are_filtered_from_status_lines() {
        assert!(contains_credentials(
            "postgresql://account:secret@localhost/example"
        ));
        assert!(contains_credentials("PASS oauth:example"));
        assert!(contains_credentials("Authorization: Bearer example"));
        assert!(!contains_credentials(
            "Réglage manquant dans la configuration : TWITCH_BOT_OAUTH_TOKEN"
        ));
    }
}
