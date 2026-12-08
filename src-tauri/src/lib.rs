mod models;
mod monitor;
mod runner;
mod shortcuts;
mod store;
mod tray;

use models::{
    AppStoreData, CommandConfig, DashboardSnapshot, GlobalShortcutConfig, LogLine, PackageManager,
    Project, RunInstanceInfo, ScriptAbGroup, StartCommandPayload, TrayPopoverConfig,
};
use runner::ProcessManager;
use std::collections::HashMap;
use std::sync::Arc;
use store::StoreManager;
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};

pub struct AppState {
    pub store: Arc<StoreManager>,
    pub pm: Arc<ProcessManager>,
}

#[tauri::command]
fn get_store(state: State<'_, AppState>) -> AppStoreData {
    state.store.get_store()
}

#[tauri::command]
fn add_project(state: State<'_, AppState>, path: String) -> Result<Project, String> {
    state.store.add_or_refresh_project(&path)
}

#[tauri::command]
fn refresh_project(state: State<'_, AppState>, project_id: String) -> Result<Project, String> {
    state.store.refresh_project(&project_id)
}

#[tauri::command]
fn update_project_pm(
    state: State<'_, AppState>,
    project_id: String,
    package_manager: PackageManager,
) -> Result<Project, String> {
    state.store.update_project_pm(&project_id, package_manager)
}

#[tauri::command]
fn update_script_default_args(
    state: State<'_, AppState>,
    project_id: String,
    script_name: String,
    default_args: String,
) -> Result<Project, String> {
    state
        .store
        .update_script_default_args(&project_id, &script_name, default_args)
}

#[tauri::command]
fn delete_project(state: State<'_, AppState>, project_id: String) -> Result<(), String> {
    state.store.delete_project(&project_id)
}

#[tauri::command]
fn save_command(
    state: State<'_, AppState>,
    command: CommandConfig,
) -> Result<CommandConfig, String> {
    state.store.save_command(command)
}

#[tauri::command]
fn delete_command(state: State<'_, AppState>, command_id: String) -> Result<(), String> {
    state.store.delete_command(&command_id)
}

#[tauri::command]
fn start_command(
    app: AppHandle,
    state: State<'_, AppState>,
    payload: StartCommandPayload,
) -> Result<RunInstanceInfo, String> {
    let info = state.pm.start_command(&app, payload)?;
    let snap = state.pm.get_snapshot();
    tray::update_tray_display(&app, &snap);
    Ok(info)
}

#[tauri::command]
fn stop_command(app: AppHandle, state: State<'_, AppState>, run_id: String) -> Result<(), String> {
    state.pm.stop_command(&run_id)?;
    let snap = state.pm.get_snapshot();
    tray::update_tray_display(&app, &snap);
    Ok(())
}

#[tauri::command]
fn stop_all_commands(app: AppHandle, state: State<'_, AppState>) {
    state.pm.stop_all();
    let snap = state.pm.get_snapshot();
    tray::update_tray_display(&app, &snap);
}

#[tauri::command]
fn send_stdin(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    input: String,
) -> Result<(), String> {
    state.pm.send_stdin(&app, &run_id, &input)
}

#[tauri::command]
fn get_dashboard_snapshot(state: State<'_, AppState>) -> DashboardSnapshot {
    state.pm.get_snapshot()
}

#[tauri::command]
fn get_run_logs(state: State<'_, AppState>, run_id: String) -> Vec<LogLine> {
    state.pm.get_run_logs(&run_id)
}

#[tauri::command]
fn clear_run_logs(state: State<'_, AppState>, run_id: String) {
    state.pm.clear_run_logs(&run_id);
}

#[tauri::command]
fn remove_run(state: State<'_, AppState>, run_id: String) -> Result<(), String> {
    state.pm.remove_run(&run_id)
}

#[tauri::command]
fn clear_finished_runs(state: State<'_, AppState>) {
    state.pm.clear_finished_runs();
}

#[tauri::command]
fn set_notify_on_finish(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Result<bool, String> {
    let saved = state.store.set_notify_on_finish(enabled)?;
    state.pm.set_notify_on_finish(saved);
    let _ = app.emit("notify-setting-changed", saved);
    Ok(saved)
}

#[tauri::command]
fn set_color_labels(
    app: AppHandle,
    state: State<'_, AppState>,
    color_labels: HashMap<String, String>,
) -> Result<HashMap<String, String>, String> {
    let saved = state.store.set_color_labels(color_labels)?;
    let _ = app.emit("color-labels-changed", &saved);
    Ok(saved)
}

pub fn show_main_window_internal(app: &AppHandle, focus_run_id: Option<String>) {
    if let Some(popover) = app.get_webview_window("tray-popover") {
        let _ = popover.hide();
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.unminimize();
        let _ = main_win.show();
        let _ = main_win.set_focus();
        if let Some(run_id) = focus_run_id {
            let _ = main_win.emit("focus-run-console", run_id);
        }
    }
}

#[tauri::command]
fn show_main_window(app: AppHandle, focus_run_id: Option<String>) {
    show_main_window_internal(&app, focus_run_id);
}

#[tauri::command]
fn set_shortcuts(
    app: AppHandle,
    state: State<'_, AppState>,
    shortcuts: GlobalShortcutConfig,
) -> Result<GlobalShortcutConfig, String> {
    let saved = state.store.set_shortcuts(shortcuts)?;
    shortcuts::sync_global_shortcuts(&app, &state.store)?;
    let _ = app.emit("shortcuts-changed", &saved);
    Ok(saved)
}

#[tauri::command]
fn save_script_group(
    app: AppHandle,
    state: State<'_, AppState>,
    group: ScriptAbGroup,
) -> Result<ScriptAbGroup, String> {
    let saved = state.store.save_script_group(group)?;
    shortcuts::sync_global_shortcuts(&app, &state.store)?;
    let groups = state.store.get_store().script_groups;
    let _ = app.emit("script-groups-changed", &groups);
    Ok(saved)
}

#[tauri::command]
fn delete_script_group(
    app: AppHandle,
    state: State<'_, AppState>,
    group_id: String,
) -> Result<(), String> {
    state.store.delete_script_group(&group_id)?;
    let _ = shortcuts::sync_global_shortcuts(&app, &state.store);
    let groups = state.store.get_store().script_groups;
    let _ = app.emit("script-groups-changed", &groups);
    Ok(())
}

#[tauri::command]
fn start_ab_group(
    app: AppHandle,
    state: State<'_, AppState>,
    group_id: String,
) -> Result<Vec<ScriptAbGroup>, String> {
    shortcuts::start_ab_group(&app, &state.store, &state.pm, &group_id)
}

#[tauri::command]
fn stop_ab_group(
    app: AppHandle,
    state: State<'_, AppState>,
    group_id: String,
) -> Result<Vec<ScriptAbGroup>, String> {
    shortcuts::stop_ab_group(&app, &state.store, &state.pm, &group_id)
}

#[tauri::command]
fn toggle_ab_group(
    app: AppHandle,
    state: State<'_, AppState>,
    group_id: String,
) -> Result<Vec<ScriptAbGroup>, String> {
    shortcuts::toggle_ab_group(&app, &state.store, &state.pm, &group_id)
}

#[tauri::command]
fn cycle_tray_script(app: AppHandle) {
    tray::cycle_tray_script(&app);
}

#[tauri::command]
fn set_tray_active_run(app: AppHandle, state: State<'_, AppState>, run_id: Option<String>) {
    let snap = state.pm.get_snapshot();
    tray::set_active_tray_run_id(&app, run_id, &snap);
}

#[tauri::command]
fn get_tray_active_run() -> Option<String> {
    tray::get_active_tray_run_id()
}

#[tauri::command]
fn kill_port(port: u16) -> Result<Vec<u32>, String> {
    monitor::kill_port(port)
}

#[tauri::command]
fn set_tray_config(
    app: AppHandle,
    state: State<'_, AppState>,
    config: TrayPopoverConfig,
) -> Result<TrayPopoverConfig, String> {
    let saved = state.store.set_tray_config(config)?;
    let _ = app.emit("tray-config-changed", &saved);
    Ok(saved)
}

#[tauri::command]
fn hide_tray_popover(app: AppHandle) {
    if let Some(popover) = app.get_webview_window("tray-popover") {
        let _ = popover.hide();
    }
}

#[tauri::command]
fn quit_app(app: AppHandle, state: State<'_, AppState>) {
    state.pm.stop_all();
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    shortcuts::handle_shortcut_event(app, shortcut, event.state());
                })
                .build(),
        )
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("无法获取应用数据目录: {}", e))?;
            let store = Arc::new(StoreManager::new(app_data_dir)?);
            let pm = Arc::new(ProcessManager::new(store.is_notify_on_finish()));

            monitor::spawn_monitor(app.handle().clone(), pm.clone());
            tray::setup_tray(app)?;
            if let Err(err) = shortcuts::sync_global_shortcuts(app.handle(), &store) {
                eprintln!("[CommandPad] 初始化全局快捷键部分失败: {}", err);
            }

            app.manage(AppState { store, pm });
            Ok(())
        })
        .on_window_event(|window, event| match (window.label(), event) {
            ("tray-popover", WindowEvent::Focused(false)) => {
                tray::mark_popover_blurred();
                let _ = window.hide();
            }
            ("main", WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            get_store,
            add_project,
            refresh_project,
            update_project_pm,
            update_script_default_args,
            delete_project,
            save_command,
            delete_command,
            start_command,
            stop_command,
            stop_all_commands,
            send_stdin,
            get_dashboard_snapshot,
            get_run_logs,
            clear_run_logs,
            remove_run,
            clear_finished_runs,
            set_notify_on_finish,
            set_color_labels,
            set_shortcuts,
            save_script_group,
            delete_script_group,
            start_ab_group,
            stop_ab_group,
            toggle_ab_group,
            cycle_tray_script,
            set_tray_active_run,
            get_tray_active_run,
            kill_port,
            set_tray_config,
            show_main_window,
            hide_tray_popover,
            quit_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building CommandPad");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<AppState>() {
                state.pm.stop_all();
            }
        }
    });
}
