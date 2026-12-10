use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
};
use tauri::Url;

const LIMIT: u64 = 64 * 1024;
const USER: &str = "TWITCH_BOT_USERNAME";
const TOKEN: &str = "TWITCH_BOT_OAUTH_TOKEN";
const CHANNEL: &str = "TWITCH_CHANNEL_NAME";
const DATABASE: &str = "DATABASE_URL";

/// The bot's Twitch account, the same for every copy of the app: it is public, so it ships with the
/// app and replaces whatever name a configuration holds. The token stays private to each machine and
/// must belong to this account (the runtime checks it before joining the chat). desktop/ui/bot.html
/// shows the same name.
pub const BOT_LOGIN: &str = "lecollecteurbot";

#[derive(Deserialize)]
pub struct Credentials {
    token: String,
    channel: String,
    database: String,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(transparent)]
pub struct Settings(BTreeMap<String, String>);

#[derive(Deserialize)]
struct LegacyPreferences {
    file: PathBuf,
}

fn read_small(path: &Path) -> Option<Vec<u8>> {
    let mut buffer = Vec::new();
    fs::File::open(path)
        .ok()?
        .take(LIMIT + 1)
        .read_to_end(&mut buffer)
        .ok()?;
    (buffer.len() as u64 <= LIMIT).then_some(buffer)
}

impl Settings {
    pub fn from_disk(path: &Path) -> Option<Self> {
        let body = protect(&read_small(path)?, false).ok()?;
        serde_json::from_slice::<Self>(&body).ok()?.validate().ok()
    }

    fn persist(&self, path: &Path) -> Result<(), String> {
        let directory = path.parent().ok_or("Dossier des réglages indisponible.")?;
        fs::create_dir_all(directory)
            .map_err(|_| "Impossible d’ouvrir le dossier des réglages.")?;
        let body = serde_json::to_vec(self).map_err(|_| "Configuration locale invalide.")?;
        let encrypted = protect(&body, true)?;
        if encrypted.len() as u64 > LIMIT {
            return Err("La configuration locale dépasse la taille maximale.".into());
        }
        let mut file = tempfile::NamedTempFile::new_in(directory)
            .map_err(|_| "Impossible de préparer la configuration locale.")?;
        file.write_all(&encrypted)
            .and_then(|_| file.as_file().sync_all())
            .map_err(|_| "Impossible d’écrire la configuration locale.")?;
        file.persist(path)
            .map_err(|_| "Impossible d’enregistrer la configuration locale.")?;
        Ok(())
    }

    pub fn initialize(
        path: &Path,
        legacy: &Path,
        runtime: &Path,
        candidates: Vec<PathBuf>,
    ) -> Option<Self> {
        if path.exists() {
            return Self::from_disk(path);
        }
        let previous = read_small(legacy)
            .and_then(|bytes| serde_json::from_slice::<LegacyPreferences>(&bytes).ok());
        for file in previous
            .into_iter()
            .map(|settings| settings.file)
            .chain(candidates)
        {
            if !file.is_file() {
                continue;
            }
            if let Some(settings) = Self::import(runtime, &file) {
                if settings.persist(path).is_ok() {
                    return Some(settings);
                }
            }
        }
        None
    }

    fn import(runtime: &Path, source: &Path) -> Option<Self> {
        let mut command = Command::new(runtime.join("node.exe"));
        command
            .arg(runtime.join("start-bot.mjs"))
            .arg("--read-settings")
            .arg(source);
        private_node(&mut command);
        let result = command.output().ok()?;
        if !result.status.success() || result.stdout.len() as u64 > LIMIT {
            return None;
        }
        serde_json::from_slice::<Self>(&result.stdout)
            .ok()?
            .validate()
            .ok()
    }

    pub fn update(path: &Path, fields: Credentials) -> Result<Self, String> {
        let mut settings = Self::from_disk(path).unwrap_or_default();
        for (key, value) in [
            (TOKEN, fields.token),
            (CHANNEL, fields.channel),
            (DATABASE, fields.database),
        ] {
            if !value.trim().is_empty() {
                settings.0.insert(key.into(), value.trim().into());
            }
        }
        let settings = settings.validate()?;
        settings.persist(path)?;
        Ok(settings)
    }

    pub fn channel(&self) -> &str {
        &self.0[CHANNEL]
    }

    fn validate(mut self) -> Result<Self, String> {
        self.0.insert(USER.into(), BOT_LOGIN.into());
        for (key, message) in [
            (USER, "Pseudo du bot Twitch invalide."),
            (CHANNEL, "Chaîne Twitch invalide."),
        ] {
            let login = self
                .0
                .get(key)
                .map(|name| name.trim().trim_start_matches('#').to_ascii_lowercase())
                .filter(|name| {
                    !name.is_empty()
                        && name.len() <= 25
                        && name
                            .bytes()
                            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
                })
                .ok_or(message)?;
            self.0.insert(key.into(), login);
        }
        let token = self
            .0
            .get(TOKEN)
            .map(|value| value.trim().trim_start_matches("oauth:"))
            .filter(|value| {
                (10..=500).contains(&value.len())
                    && value
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
            })
            .ok_or("Jeton Twitch du bot invalide.")?;
        self.0.insert(TOKEN.into(), format!("oauth:{token}"));
        let database = self
            .0
            .get(DATABASE)
            .and_then(|value| {
                (value.len() <= 4096)
                    .then(|| Url::parse(value).ok())
                    .flatten()
            })
            .filter(|url| {
                matches!(url.scheme(), "postgres" | "postgresql")
                    && url.host_str().is_some()
                    && url.path().len() > 1
            });
        if database.is_none() {
            return Err("Adresse PostgreSQL du bot invalide.".into());
        }
        Ok(self)
    }
}

pub fn private_node(command: &mut Command) {
    command
        .env_remove("NODE_OPTIONS")
        .env_remove("NODE_PATH")
        .env_remove("NODE_PG_FORCE_NATIVE");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
}

#[cfg(windows)]
fn protect(bytes: &[u8], encrypt: bool) -> Result<Vec<u8>, String> {
    use std::{ptr, slice};
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::Cryptography::{
            CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
        },
    };
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_ptr().cast_mut(),
    };
    let mut output = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: ptr::null_mut(),
    };
    // DPAPI retains ownership of its output until LocalFree.
    unsafe {
        let ok = if encrypt {
            CryptProtectData(
                &input,
                ptr::null(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                ptr::null_mut(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        };
        if ok == 0 || output.pbData.is_null() || output.cbData == 0 {
            if !output.pbData.is_null() {
                LocalFree(output.pbData.cast());
            }
            return Err("Windows n’a pas pu protéger ou lire les réglages du bot.".into());
        }
        let result = slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(result)
    }
}

#[cfg(not(windows))]
fn protect(_: &[u8], _: bool) -> Result<Vec<u8>, String> {
    Err("La configuration locale du bot utilise Windows.".into())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn encrypted_settings_are_replaceable_and_preserve_blanks() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("bot.dat");
        let secret = "sampleTwitchSecret123";
        assert!(Settings::update(
            &path,
            Credentials {
                token: secret.into(),
                channel: "#stream_test".into(),
                database: "postgresql://test:test@127.0.0.1:1/test".into(),
            }
        )
        .is_ok());
        assert!(!fs::read(&path)
            .unwrap()
            .windows(secret.len())
            .any(|part| part == secret.as_bytes()));
        assert!(Settings::update(
            &path,
            Credentials {
                token: "".into(),
                channel: "stream_updated".into(),
                database: "".into(),
            }
        )
        .is_ok());
        let saved = Settings::from_disk(&path).unwrap();
        assert_eq!(saved.channel(), "stream_updated");
        assert_eq!(saved.0.get(TOKEN).unwrap(), &format!("oauth:{secret}"));
        assert_eq!(saved.0.get(USER).unwrap(), BOT_LOGIN);
    }

    #[test]
    fn the_shipped_bot_name_replaces_a_stored_one() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("bot.dat");
        let stored = Settings(BTreeMap::from([
            (USER.to_owned(), "ancien_bot".to_owned()),
            (TOKEN.to_owned(), "oauth:storedToken12345".to_owned()),
            (CHANNEL.to_owned(), "les_doseurs".to_owned()),
            (DATABASE.to_owned(), "postgresql://test:test@127.0.0.1:1/test".to_owned()),
        ]));
        stored.persist(&path).unwrap();
        let saved = Settings::from_disk(&path).unwrap();
        assert_eq!(saved.0.get(USER).unwrap(), BOT_LOGIN);
        assert_eq!(saved.channel(), "les_doseurs");
    }

    #[test]
    fn existing_configuration_is_imported_with_its_linked_twitch_identity() {
        let temp = tempfile::tempdir().unwrap();
        let runtime = Path::new(env!("CARGO_MANIFEST_DIR")).join("runtime");
        let source = temp.path().join(".env.neon.local");
        fs::write(&source, "DATABASE_URL=postgresql://test:test@127.0.0.1:1/db\nTWITCH_BOT_ENV_FILE=./twitch.env\n").unwrap();
        fs::write(temp.path().join("twitch.env"), "TWITCH_BOT_USERNAME=bot_fixture\nTWITCH_BOT_OAUTH_TOKEN=fixtureToken654321\nTWITCH_CHANNEL_NAME=chat_test\n").unwrap();
        let path = temp.path().join("bot.dat");
        let settings = Settings::initialize(
            &path,
            &temp.path().join("old.json"),
            &runtime,
            vec![fs::canonicalize(source).unwrap()],
        )
        .unwrap();
        assert_eq!(settings.channel(), "chat_test");
        assert_eq!(settings.0.get(USER).unwrap(), BOT_LOGIN);
        assert!(Settings::from_disk(&path).is_some());
    }
}
