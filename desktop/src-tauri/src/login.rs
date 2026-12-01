use crate::{open_external, show_window, ADMIN, DASHBOARD};
use std::thread;
use tauri::{AppHandle, Manager, Url};

const SITE: &str = "le-collecteur-de-dose.vercel.app";

pub fn url(path: &str) -> Url {
    Url::parse(&format!("https://{SITE}{path}")).expect("fixed site URL")
}

pub fn safe_https(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port_or_known_default() == Some(443)
        && url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none()
}

pub fn site_url(url: &Url) -> bool {
    safe_https(url) && url.host_str() == Some(SITE)
}

fn token_parameter(url: &Url, name: &str) -> Option<String> {
    let mut params = url.query_pairs();
    let (key, value) = params.next()?;
    if key != name || params.next().is_some() || value.len() > 4096 || url.fragment().is_some() {
        return None;
    }

    let parts: Vec<_> = value.split('.').collect();
    match parts.as_slice() {
        [header, "", iv, ciphertext, tag]
            if [header, iv, ciphertext, tag].iter().all(|part| {
                !part.is_empty()
                    && part
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
            }) =>
        {
            Some(value.into_owned())
        }
        _ => None,
    }
}

fn launch_from_dashboard(app: &AppHandle, target: &Url) -> bool {
    if !site_url(target) {
        return false;
    }
    match target.path() {
        "/auth/twitch/start" | "/auth/twitch" => {
            let app = app.clone();
            let _ = app.clone().run_on_main_thread(move || {
                if let Some(view) = app.get_webview(DASHBOARD) {
                    let _ = view.navigate(url("/auth/desktop/start"));
                }
            });
            true
        }
        "/auth/desktop/browser" => {
            if token_parameter(target, "flow").is_some() {
                open_external(app, target);
            }
            true
        }
        _ => false,
    }
}

pub fn navigation(app: &AppHandle, target: &Url) -> bool {
    site_url(target) && !launch_from_dashboard(app, target)
}

pub fn popup(app: &AppHandle, target: &Url) {
    if !launch_from_dashboard(app, target) {
        open_external(app, target);
    }
}

fn finish_url(target: &Url) -> Option<Url> {
    if target.scheme() != "collecteur-admin"
        || target.host_str() != Some("session")
        || !matches!(target.path(), "" | "/")
        || target.port().is_some()
        || !target.username().is_empty()
        || target.password().is_some()
    {
        return None;
    }
    let ticket = token_parameter(target, "ticket")?;
    let mut finish = url("/auth/desktop/finish");
    finish.set_fragment(Some(&format!("ticket={ticket}")));
    Some(finish)
}

pub fn initial_page() -> Url {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let finish = match args.as_slice() {
        [arg] => arg.to_str().and_then(callback),
        _ => None,
    };
    finish.unwrap_or_else(|| url("/admin"))
}

fn callback(arg: &str) -> Option<Url> {
    Url::parse(arg).ok().as_ref().and_then(finish_url)
}

pub fn activate(app: &AppHandle, args: Vec<String>) {
    let finish = match args.as_slice() {
        [_, arg] => callback(arg),
        _ => None,
    };
    // WebView2 navigation must run outside the synchronous Windows WM_COPYDATA callback.
    let app = app.clone();
    thread::spawn(move || {
        let _ = app.clone().run_on_main_thread(move || {
            if let Some(finish) = finish {
                if let Some(view) = app.get_webview(DASHBOARD) {
                    let _ = view.navigate(finish);
                }
            }
            let _ = show_window(&app, ADMIN);
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_return_can_only_navigate_to_the_fixed_https_callback() {
        for path in ["", "/"] {
            let accepted = format!("collecteur-admin://session{path}?ticket=ab..cd.ef.gh");
            assert_eq!(
                callback(&accepted).unwrap().as_str(),
                "https://le-collecteur-de-dose.vercel.app/auth/desktop/finish#ticket=ab..cd.ef.gh",
            );
        }
        for invalid in [
            "https://session?ticket=ab..cd.ef.gh",
            "collecteur-admin://session.example.org?ticket=ab..cd.ef.gh",
            "collecteur-admin://user@session?ticket=ab..cd.ef.gh",
            "collecteur-admin://session/redirect?ticket=ab..cd.ef.gh",
            "collecteur-admin://session?ticket=ab..cd.ef.gh&ticket=bad",
            "collecteur-admin://session?ticket=ab..cd.ef.gh#invalid",
            "collecteur-admin://session?ticket=ab..cd.ef.%3C",
        ] {
            assert!(
                finish_url(&Url::parse(invalid).unwrap()).is_none(),
                "{invalid}"
            );
        }
    }
}
