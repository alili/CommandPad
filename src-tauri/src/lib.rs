mod models;
mod monitor;
mod runner;
mod store;
mod tray;

use models::{
    AppStoreData, CommandConfig, DashboardSnapshot, LogLine, PackageManager, Project,
    RunInstanceInfo, StartCommandPayload,
};
use runner::ProcessManager;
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
    state.pm.start_command(&app, payload)
}

#[tauri::command]
fn stop_command(state: State<'_, AppState>, run_id: String) -> Result<(), String> {
    state.pm.stop_command(&run_id)
}

#[tauri::command]
fn stop_all_commands(state: State<'_, AppState>) {
    state.pm.stop_all();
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
fn show_main_window(app: AppHandle, focus_run_id: Option<String>) {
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
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("无法获取应用数据目录: {}", e))?;
            let store = Arc::new(StoreManager::new(app_data_dir)?);
            let pm = Arc::new(ProcessManager::new(store.is_notify_on_finish()));

            monitor::spawn_monitor(app.handle().clone(), pm.clone());
            tray::setup_tray(app)?;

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
