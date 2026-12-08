use crate::models::{RunStatus, ScriptAbGroup, StartCommandPayload};
use crate::runner::ProcessManager;
use crate::store::StoreManager;
use crate::AppState;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Debug, Clone)]
pub enum ShortcutAction {
    ToggleTrayPopover,
    ShowMainWindow,
    StopAll,
    ToggleAbGroup(String),
    StartAbGroup(String),
    StopAbGroup(String),
}

static SHORTCUT_BINDINGS: OnceLock<Mutex<HashMap<u32, ShortcutAction>>> = OnceLock::new();

fn bindings_map() -> &'static Mutex<HashMap<u32, ShortcutAction>> {
    SHORTCUT_BINDINGS.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn handle_shortcut_event(app: &AppHandle, shortcut: &Shortcut, state: ShortcutState) {
    if state != ShortcutState::Pressed {
        return;
    }
    let action = {
        let guard = bindings_map().lock().unwrap();
        guard.get(&shortcut.id()).cloned()
    };
    let Some(action) = action else {
        return;
    };

    match action {
        ShortcutAction::ToggleTrayPopover => {
            crate::tray::toggle_tray_popover(app);
        }
        ShortcutAction::ShowMainWindow => {
            crate::show_main_window_internal(app, None);
        }
        ShortcutAction::StopAll => {
            if let Some(st) = app.try_state::<AppState>() {
                st.pm.stop_all();
                let snap = st.pm.get_snapshot();
                crate::tray::update_tray_display(app, &snap);
            }
        }
        ShortcutAction::ToggleAbGroup(group_id) => {
            if let Some(st) = app.try_state::<AppState>() {
                if let Err(err) = toggle_ab_group(app, &st.store, &st.pm, &group_id) {
                    let _ = app.emit("shortcut-action-error", err);
                }
            }
        }
        ShortcutAction::StartAbGroup(group_id) => {
            if let Some(st) = app.try_state::<AppState>() {
                if let Err(err) = start_ab_group(app, &st.store, &st.pm, &group_id) {
                    let _ = app.emit("shortcut-action-error", err);
                }
            }
        }
        ShortcutAction::StopAbGroup(group_id) => {
            if let Some(st) = app.try_state::<AppState>() {
                if let Err(err) = stop_ab_group(app, &st.store, &st.pm, &group_id) {
                    let _ = app.emit("shortcut-action-error", err);
                }
            }
        }
    }
}

pub fn sync_global_shortcuts(app: &AppHandle, store: &StoreManager) -> Result<(), String> {
    let data = store.get_store();
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let mut map = bindings_map().lock().unwrap();
    map.clear();

    let mut errors: Vec<String> = Vec::new();

    let mut register_one = |label: &str, raw: &Option<String>, action: ShortcutAction| {
        let Some(text) = raw.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) else {
            return;
        };
        match text.parse::<Shortcut>() {
            Ok(shortcut) => {
                if map.contains_key(&shortcut.id()) {
                    errors.push(format!("快捷键冲突（{}）: {}", label, text));
                    return;
                }
                if let Err(err) = gs.register(shortcut) {
                    errors.push(format!("注册快捷键失败（{} / {}）: {}", label, text, err));
                } else {
                    map.insert(shortcut.id(), action);
                }
            }
            Err(err) => {
                errors.push(format!("无效快捷键格式（{} / {}）: {}", label, text, err));
            }
        }
    };

    register_one(
        "唤起/隐藏状态栏弹窗",
        &data.shortcuts.toggle_tray_popover,
        ShortcutAction::ToggleTrayPopover,
    );
    register_one(
        "显示主窗口",
        &data.shortcuts.show_main_window,
        ShortcutAction::ShowMainWindow,
    );
    register_one(
        "停止全部运行脚本",
        &data.shortcuts.stop_all,
        ShortcutAction::StopAll,
    );

    for group in &data.script_groups {
        register_one(
            &format!("AB组[{}]启停切换", group.name),
            &group.toggle_shortcut,
            ShortcutAction::ToggleAbGroup(group.id.clone()),
        );
        register_one(
            &format!("AB组[{}]运行", group.name),
            &group.start_shortcut,
            ShortcutAction::StartAbGroup(group.id.clone()),
        );
        register_one(
            &format!("AB组[{}]停止", group.name),
            &group.stop_shortcut,
            ShortcutAction::StopAbGroup(group.id.clone()),
        );
    }

    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join("；"))
    }
}

fn stop_running_instances(pm: &ProcessManager, source_type: &str, source_id: &str) {
    let snap = pm.get_snapshot();
    for run in snap.runs {
        if run.status == RunStatus::Running
            && run.source_type == source_type
            && run.source_id == source_id
        {
            let _ = pm.stop_command(&run.run_id);
        }
    }
}

fn is_instance_running(pm: &ProcessManager, source_type: &str, source_id: &str) -> bool {
    let snap = pm.get_snapshot();
    snap.runs.iter().any(|r| {
        r.status == RunStatus::Running
            && r.source_type == source_type
            && r.source_id == source_id
    })
}

pub fn start_ab_group(
    app: &AppHandle,
    store: &StoreManager,
    pm: &ProcessManager,
    group_id: &str,
) -> Result<Vec<ScriptAbGroup>, String> {
    let group = store
        .get_script_group(group_id)
        .ok_or_else(|| "未找到指定 AB 组".to_string())?;

    if group.start_command.trim().is_empty() {
        return Err(format!("AB 组「{}」尚未配置启动脚本", group.name));
    }

    if !is_instance_running(pm, "ab_group_start", &group.id) {
        let payload = StartCommandPayload {
            source_type: "ab_group_start".to_string(),
            source_id: group.id.clone(),
            project_id: group.project_id.clone(),
            project_name: None,
            name: format!("{} · {}", group.name, group.start_label),
            command: group.start_command.clone(),
            args: group.start_args.clone(),
            cwd: group.cwd.clone(),
            use_shell: group.use_shell,
            env: group.env.clone(),
        };
        pm.start_command(app, payload)?;
    }

    let groups = store.set_script_group_state(group_id, "running")?;
    let snap = pm.get_snapshot();
    crate::tray::update_tray_display(app, &snap);
    let _ = app.emit("script-groups-changed", &groups);
    Ok(groups)
}

pub fn stop_ab_group(
    app: &AppHandle,
    store: &StoreManager,
    pm: &ProcessManager,
    group_id: &str,
) -> Result<Vec<ScriptAbGroup>, String> {
    let group = store
        .get_script_group(group_id)
        .ok_or_else(|| "未找到指定 AB 组".to_string())?;

    stop_running_instances(pm, "ab_group_start", &group.id);

    if !group.stop_command.trim().is_empty() {
        let groups = store.set_script_group_state(group_id, "stopping")?;
        let _ = app.emit("script-groups-changed", &groups);

        if !is_instance_running(pm, "ab_group_stop", &group.id) {
            let payload = StartCommandPayload {
                source_type: "ab_group_stop".to_string(),
                source_id: group.id.clone(),
                project_id: group.project_id.clone(),
                project_name: None,
                name: format!("{} · {}", group.name, group.stop_label),
                command: group.stop_command.clone(),
                args: group.stop_args.clone(),
                cwd: group.cwd.clone(),
                use_shell: group.use_shell,
                env: group.env.clone(),
            };
            if let Err(err) = pm.start_command(app, payload) {
                let reset = store.set_script_group_state(group_id, "idle")?;
                let _ = app.emit("script-groups-changed", &reset);
                return Err(err);
            }
        }

        let snap = pm.get_snapshot();
        crate::tray::update_tray_display(app, &snap);
        Ok(groups)
    } else {
        let groups = store.set_script_group_state(group_id, "idle")?;
        let snap = pm.get_snapshot();
        crate::tray::update_tray_display(app, &snap);
        let _ = app.emit("script-groups-changed", &groups);
        Ok(groups)
    }
}

pub fn toggle_ab_group(
    app: &AppHandle,
    store: &StoreManager,
    pm: &ProcessManager,
    group_id: &str,
) -> Result<Vec<ScriptAbGroup>, String> {
    let group = store
        .get_script_group(group_id)
        .ok_or_else(|| "未找到指定 AB 组".to_string())?;

    match group.state.as_str() {
        "running" => stop_ab_group(app, store, pm, group_id),
        "stopping" => Ok(store.get_store().script_groups),
        _ => start_ab_group(app, store, pm, group_id),
    }
}
