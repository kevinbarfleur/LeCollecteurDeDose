use crate::{login, DASHBOARD, PANEL};
use serde::Deserialize;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Rect, Url, Webview};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Placement {
    left: f64,
    top: f64,
    width: f64,
    height: f64,
    toolbar_bottom: f64,
    ratio: f64,
}

pub fn on_bot_tab(url: &Url) -> bool {
    login::site_url(url)
        && url.path() == "/admin"
        && url
            .query_pairs()
            .any(|(key, value)| key == "tab" && value == "bot")
}

pub fn hide(app: &AppHandle) {
    if let Some(view) = app.get_webview(PANEL) {
        let _ = view.hide();
    }
}

#[tauri::command]
pub fn place_desktop_bot(view: Webview, placement: Option<Placement>) -> Result<(), String> {
    let url = view.url().map_err(|_| "Administration indisponible.")?;
    if view.label() != DASHBOARD || !login::site_url(&url) || url.path() != "/admin" {
        return Err("Placement réservé à l’administration.".into());
    }
    let app = view.app_handle();
    let Some(placement) = placement.filter(|_| on_bot_tab(&url)) else {
        hide(app);
        return Ok(());
    };
    let scale = view
        .window()
        .scale_factor()
        .map_err(|_| "Échelle indisponible.")?;
    let bounds = view
        .bounds()
        .map_err(|_| "Surface d’administration indisponible.")?;
    let viewport = bounds.size.to_physical::<u32>(scale);
    let origin = bounds.position.to_physical::<i32>(scale);
    let Some(slice) = placement.clip(viewport) else {
        hide(app);
        return Ok(());
    };
    let panel = app
        .get_webview(PANEL)
        .ok_or("Contrôles du bot indisponibles.")?;
    panel
        .set_bounds(Rect {
            position: PhysicalPosition::new(origin.x + slice.left, origin.y + slice.top).into(),
            size: PhysicalSize::new(slice.width, slice.height).into(),
        })
        .map_err(|_| "Impossible d’afficher les contrôles du bot.")?;
    // Clip the native view to the visible card area while preserving its internal layout during scroll.
    panel
        .eval(format!(
            "window.positionBotPanel?.({},{},{},{})",
            slice.full_width / scale,
            slice.full_height / scale,
            slice.trim_left / scale,
            slice.trim_top / scale
        ))
        .map_err(|_| "Contrôles du bot indisponibles.")?;
    panel
        .show()
        .map_err(|_| "Impossible d’afficher les contrôles du bot.".into())
}

struct Slice {
    left: i32,
    top: i32,
    width: u32,
    height: u32,
    full_width: f64,
    full_height: f64,
    trim_left: f64,
    trim_top: f64,
}

impl Placement {
    fn clip(&self, viewport: PhysicalSize<u32>) -> Option<Slice> {
        if !(0.5..=8.0).contains(&self.ratio)
            || [self.left, self.top, self.toolbar_bottom]
                .iter()
                .any(|value| !value.is_finite() || value.abs() > 100_000.0)
            || !(80.0..=4096.0).contains(&self.width)
            || !(30.0..=900.0).contains(&self.height)
        {
            return None;
        }
        let full_left = (self.left * self.ratio).round();
        let full_top = (self.top * self.ratio).round();
        let full_width = (self.width * self.ratio).round();
        let full_height = (self.height * self.ratio).round();
        let left = full_left.max(0.0);
        let top = full_top
            .max(self.toolbar_bottom * self.ratio)
            .max(0.0)
            .ceil();
        let right = (full_left + full_width).min(f64::from(viewport.width));
        let bottom = (full_top + full_height).min(f64::from(viewport.height));
        if right - left < 80.0 || bottom - top < 20.0 {
            return None;
        }
        Some(Slice {
            left: left as i32,
            top: top as i32,
            width: (right - left) as u32,
            height: (bottom - top) as u32,
            full_width,
            full_height,
            trim_left: left - full_left,
            trim_top: top - full_top,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn controls_are_clipped_below_the_sticky_admin_header() {
        let card = Placement {
            left: 250.0,
            top: 20.0,
            width: 900.0,
            height: 300.0,
            toolbar_bottom: 80.0,
            ratio: 1.25,
        };
        let slice = card.clip(PhysicalSize::new(1200, 1000)).unwrap();
        assert_eq!(
            (slice.left, slice.top, slice.width, slice.height),
            (313, 100, 887, 300)
        );
        assert_eq!(slice.trim_top, 75.0);
        assert!(Placement {
            top: -900.0,
            ..card
        }
        .clip(PhysicalSize::new(1200, 1000))
        .is_none());
    }
}
