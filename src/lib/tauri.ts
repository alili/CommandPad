import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  AppStoreData,
  CommandConfig,
  DashboardSnapshot,
  LogLine,
  PackageManager,
  Project,
  RunInstanceInfo,
  StartCommandPayload,
} from "../types";

export const api = {
  getStore: () => invoke<AppStoreData>("get_store"),
  addProject: (path: string) => invoke<Project>("add_project", { path }),
  refreshProject: (projectId: string) => invoke<Project>("refresh_project", { projectId }),
  updateProjectPm: (projectId: string, packageManager: PackageManager) =>
    invoke<Project>("update_project_pm", { projectId, packageManager }),
  updateScriptDefaultArgs: (projectId: string, scriptName: string, defaultArgs: string) =>
    invoke<Project>("update_script_default_args", { projectId, scriptName, defaultArgs }),
  deleteProject: (projectId: string) => invoke<void>("delete_project", { projectId }),
  saveCommand: (command: CommandConfig) => invoke<CommandConfig>("save_command", { command }),
  deleteCommand: (commandId: string) => invoke<void>("delete_command", { commandId }),

  startCommand: (payload: StartCommandPayload) =>
    invoke<RunInstanceInfo>("start_command", { payload }),
  stopCommand: (runId: string) => invoke<void>("stop_command", { runId }),
  stopAllCommands: () => invoke<void>("stop_all_commands"),
  sendStdin: (runId: string, input: string) => invoke<void>("send_stdin", { runId, input }),
  getDashboardSnapshot: () => invoke<DashboardSnapshot>("get_dashboard_snapshot"),
  getRunLogs: (runId: string) => invoke<LogLine[]>("get_run_logs", { runId }),
  clearRunLogs: (runId: string) => invoke<void>("clear_run_logs", { runId }),
  removeRun: (runId: string) => invoke<void>("remove_run", { runId }),
  clearFinishedRuns: () => invoke<void>("clear_finished_runs"),
  setNotifyOnFinish: (enabled: boolean) =>
    invoke<boolean>("set_notify_on_finish", { enabled }),

  pickDirectory: async (title = "选择文件夹"): Promise<string | null> => {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title,
    });
    if (typeof selected === "string") return selected;
    return null;
  },

  openExternalUrl: (url: string) => openUrl(url),

  showMainWindow: (focusRunId?: string) =>
    invoke<void>("show_main_window", { focusRunId: focusRunId ?? null }),
  hideTrayPopover: () => invoke<void>("hide_tray_popover"),
  quitApp: () => invoke<void>("quit_app"),

  onFocusRunConsole: (cb: (runId: string) => void): Promise<UnlistenFn> =>
    listen<string>("focus-run-console", (e) => cb(e.payload)),

  onLog: (cb: (line: LogLine) => void): Promise<UnlistenFn> =>
    listen<LogLine>("command-log", (e) => cb(e.payload)),

  onStatus: (cb: (info: RunInstanceInfo) => void): Promise<UnlistenFn> =>
    listen<RunInstanceInfo>("command-status", (e) => cb(e.payload)),

  onMetrics: (cb: (snapshot: DashboardSnapshot) => void): Promise<UnlistenFn> =>
    listen<DashboardSnapshot>("dashboard-metrics", (e) => cb(e.payload)),
};
