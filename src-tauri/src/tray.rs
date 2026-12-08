use crate::models::{DashboardSnapshot, RunStatus};
use crate::AppState;
use chrono::Utc;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::Mutex;
use tauri::{
    image::Image,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Emitter, LogicalPosition, LogicalSize, Manager,
};

pub const TRAY_ID: &str = "commandpad-tray";
static LAST_BLUR_MS: AtomicI64 = AtomicI64::new(0);
static ACTIVE_TRAY_RUN_ID: Mutex<Option<String>> = Mutex::new(None);
static LAST_TRAY_RECT: Mutex<Option<(f64, f64, f64, f64)>> = Mutex::new(None);

pub fn mark_popover_blurred() {
    LAST_BLUR_MS.store(Utc::now().timestamp_millis(), Ordering::Relaxed);
}

pub fn get_active_tray_run_id() -> Option<String> {
    ACTIVE_TRAY_RUN_ID.lock().unwrap().clone()
}

pub fn set_active_tray_run_id(app: &AppHandle, run_id: Option<String>, snapshot: &DashboardSnapshot) {
    {
        let mut guard = ACTIVE_TRAY_RUN_ID.lock().unwrap();
        *guard = run_id.clone();
    }
    update_tray_display(app, snapshot);
    let _ = app.emit("tray-active-script-changed", run_id);
}

fn truncate_label(s: &str, max_chars: usize) -> String {
    let chars: Vec<char> = s.chars().collect();
    if chars.len() <= max_chars {
        s.to_string()
    } else {
        let head: String = chars[..max_chars.saturating_sub(1)].iter().collect();
        format!("{}…", head)
    }
}

pub fn update_tray_display(app: &AppHandle, snapshot: &DashboardSnapshot) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };

    let running: Vec<_> = snapshot
        .runs
        .iter()
        .filter(|r| r.status == RunStatus::Running)
        .collect();

    if running.is_empty() {
        *ACTIVE_TRAY_RUN_ID.lock().unwrap() = None;
        let _ = tray.set_title(None::<&str>);
        return;
    }

    let mut active_guard = ACTIVE_TRAY_RUN_ID.lock().unwrap();
    let idx = active_guard
        .as_ref()
        .and_then(|id| running.iter().position(|r| &r.run_id == id))
        .unwrap_or(0);

    let active_run = running[idx];
    if active_guard.as_deref() != Some(active_run.run_id.as_str()) {
        *active_guard = Some(active_run.run_id.clone());
    }
    let short_name = truncate_label(&active_run.name, 16);
    let title = if running.len() == 1 {
        format!("1 · {}", short_name)
    } else {
        format!("{}/{} · {}", idx + 1, running.len(), short_name)
    };
    let _ = tray.set_title(Some(title));
}

pub fn cycle_tray_script(app: &AppHandle) {
    let Some(state) = app.try_state::<AppState>() else {
        return;
    };
    let snapshot = state.pm.get_snapshot();
    let running: Vec<_> = snapshot
        .runs
        .iter()
        .filter(|r| r.status == RunStatus::Running)
        .collect();

    if running.is_empty() {
        let _ = app.emit("tray-cycle-item", ());
        return;
    }

    let next_id = {
        let guard = ACTIVE_TRAY_RUN_ID.lock().unwrap();
        let cur_idx = guard
            .as_ref()
            .and_then(|id| running.iter().position(|r| &r.run_id == id));
        let next_idx = match cur_idx {
            Some(i) => (i + 1) % running.len(),
            None => 0,
        };
        running[next_idx].run_id.clone()
    };

    set_active_tray_run_id(app, Some(next_id), &snapshot);
}

pub fn toggle_tray_popover(app: &AppHandle) {
    let Some(win) = app.get_webview_window("tray-popover") else {
        return;
    };

    if win.is_visible().unwrap_or(false) {
        let _ = win.hide();
        return;
    }

    let scale = win.scale_factor().unwrap_or(1.0);
    let win_size = win
        .outer_size()
        .map(|s| s.to_logical::<f64>(scale))
        .unwrap_or_else(|_| LogicalSize::new(360.0, 460.0));

    let rect_opt = *LAST_TRAY_RECT.lock().unwrap();
    let (mut x, mut y) = if let Some((rx, ry, rw, rh)) = rect_opt {
        (rx + rw / 2.0 - win_size.width / 2.0, ry + rh + 4.0)
    } else if let Ok(Some(mon)) = win.current_monitor().or_else(|_| app.primary_monitor()) {
        let m_pos = mon.position().to_logical::<f64>(scale);
        let m_size = mon.size().to_logical::<f64>(scale);
        (m_pos.x + m_size.width - win_size.width - 16.0, m_pos.y + 30.0)
    } else {
        (100.0, 40.0)
    };

    if let Ok(Some(mon)) = win.current_monitor().or_else(|_| app.primary_monitor()) {
        let m_pos = mon.position().to_logical::<f64>(scale);
        let m_size = mon.size().to_logical::<f64>(scale);
        let min_x = m_pos.x + 8.0;
        let max_x = m_pos.x + m_size.width - win_size.width - 8.0;
        if max_x >= min_x {
            x = x.clamp(min_x, max_x);
        }
        let max_y = m_pos.y + m_size.height - win_size.height - 8.0;
        if max_y >= m_pos.y {
            y = y.clamp(m_pos.y + 4.0, max_y);
        }
    }

    let _ = win.set_position(LogicalPosition::new(x, y));
    let _ = win.show();
    let _ = win.set_focus();
    let _ = app.emit("tray-popover-shown", ());
}

pub fn setup_tray(app: &App) -> tauri::Result<()> {
    let icon = Image::from_bytes(include_bytes!("../icons/tray-icon.png"))?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon_templated(icon)
        .tooltip("CommandPad")
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                let app = tray.app_handle();
                let Some(win) = app.get_webview_window("tray-popover") else {
                    return;
                };

                let scale = win.scale_factor().unwrap_or(1.0);
                let pos = rect.position.to_logical::<f64>(scale);
                let size = rect.size.to_logical::<f64>(scale);
                *LAST_TRAY_RECT.lock().unwrap() =
                    Some((pos.x, pos.y, size.width, size.height));

                if win.is_visible().unwrap_or(false) {
                    let _ = win.hide();
                    return;
                }

                // 避免点击状态栏图标时先触发失焦 hide 再触发 click 导致闪现重开
                let now_ms = Utc::now().timestamp_millis();
                if now_ms - LAST_BLUR_MS.load(Ordering::Relaxed) < 220 {
                    return;
                }

                toggle_tray_popover(app);
            }
        })
        .build(app)?;

    Ok(())
}
