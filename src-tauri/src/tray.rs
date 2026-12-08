use chrono::Utc;
use std::sync::atomic::{AtomicI64, Ordering};
use tauri::{
    image::Image,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, LogicalPosition, LogicalSize, Manager,
};

pub const TRAY_ID: &str = "commandpad-tray";
static LAST_BLUR_MS: AtomicI64 = AtomicI64::new(0);

pub fn mark_popover_blurred() {
    LAST_BLUR_MS.store(Utc::now().timestamp_millis(), Ordering::Relaxed);
}

pub fn update_tray_badge(app: &AppHandle, running_count: usize) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if running_count > 0 {
            let _ = tray.set_title(Some(format!("{}", running_count)));
        } else {
            let _ = tray.set_title(None::<&str>);
        }
    }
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

                if win.is_visible().unwrap_or(false) {
                    let _ = win.hide();
                    return;
                }

                // 避免点击状态栏图标时先触发失焦 hide 再触发 click 导致闪现重开
                let now_ms = Utc::now().timestamp_millis();
                if now_ms - LAST_BLUR_MS.load(Ordering::Relaxed) < 220 {
                    return;
                }

                let scale = win.scale_factor().unwrap_or(1.0);
                let pos = rect.position.to_logical::<f64>(scale);
                let size = rect.size.to_logical::<f64>(scale);
                let win_size = win
                    .outer_size()
                    .map(|s| s.to_logical::<f64>(scale))
                    .unwrap_or_else(|_| LogicalSize::new(360.0, 430.0));

                let mut x = pos.x + size.width / 2.0 - win_size.width / 2.0;
                let y = pos.y + size.height + 4.0;

                if let Ok(Some(mon)) = win.current_monitor().or_else(|_| app.primary_monitor()) {
                    let m_pos = mon.position().to_logical::<f64>(scale);
                    let m_size = mon.size().to_logical::<f64>(scale);
                    let min_x = m_pos.x + 8.0;
                    let max_x = m_pos.x + m_size.width - win_size.width - 8.0;
                    if max_x >= min_x {
                        x = x.clamp(min_x, max_x);
                    }
                }

                let _ = win.set_position(LogicalPosition::new(x, y));
                let _ = win.show();
                let _ = win.set_focus();
            }
        })
        .build(app)?;

    Ok(())
}
