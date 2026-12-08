import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  AppStoreData,
  CommandConfig,
  DashboardSnapshot,
  GlobalShortcutConfig,
  LogLine,
  PackageManager,
  Project,
  RunInstanceInfo,
  ScriptAbGroup,
  StartCommandPayload,
  TrayPopoverConfig,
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
  setColorLabels: (colorLabels: Record<string, string>) =>
    invoke<Record<string, string>>("set_color_labels", { colorLabels }),
  setShortcuts: (shortcuts: GlobalShortcutConfig) =>
    invoke<GlobalShortcutConfig>("set_shortcuts", { shortcuts }),
  saveScriptGroup: (group: ScriptAbGroup) =>
    invoke<ScriptAbGroup>("save_script_group", { group }),
  deleteScriptGroup: (groupId: string) =>
    invoke<void>("delete_script_group", { groupId }),
  startAbGroup: (groupId: string) =>
    invoke<ScriptAbGroup[]>("start_ab_group", { groupId }),
  stopAbGroup: (groupId: string) =>
    invoke<ScriptAbGroup[]>("stop_ab_group", { groupId }),
  toggleAbGroup: (groupId: string) =>
    invoke<ScriptAbGroup[]>("toggle_ab_group", { groupId }),
  cycleTrayScript: () => invoke<void>("cycle_tray_script"),
  setTrayActiveRun: (runId: string | null) =>
    invoke<void>("set_tray_active_run", { runId }),
  getTrayActiveRun: () => invoke<string | null>("get_tray_active_run"),
  killPort: (port: number) => invoke<number[]>("kill_port", { port }),
  setTrayConfig: (config: TrayPopoverConfig) =>
    invoke<TrayPopoverConfig>("set_tray_config", { config }),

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

  onColorLabelsChanged: (cb: (colorLabels: Record<string, string>) => void): Promise<UnlistenFn> =>
    listen<Record<string, string>>("color-labels-changed", (e) => cb(e.payload)),

  onShortcutsChanged: (cb: (shortcuts: GlobalShortcutConfig) => void): Promise<UnlistenFn> =>
    listen<GlobalShortcutConfig>("shortcuts-changed", (e) => cb(e.payload)),

  onScriptGroupsChanged: (cb: (groups: ScriptAbGroup[]) => void): Promise<UnlistenFn> =>
    listen<ScriptAbGroup[]>("script-groups-changed", (e) => cb(e.payload)),

  onTrayActiveScriptChanged: (cb: (runId: string | null) => void): Promise<UnlistenFn> =>
    listen<string | null>("tray-active-script-changed", (e) => cb(e.payload)),

  onTrayCycleItem: (cb: () => void): Promise<UnlistenFn> =>
    listen<void>("tray-cycle-item", () => cb()),

  onTrayPopoverShown: (cb: () => void): Promise<UnlistenFn> =>
    listen<void>("tray-popover-shown", () => cb()),

  onShortcutActionError: (cb: (err: string) => void): Promise<UnlistenFn> =>
    listen<string>("shortcut-action-error", (e) => cb(e.payload)),

  onTrayConfigChanged: (cb: (config: TrayPopoverConfig) => void): Promise<UnlistenFn> =>
    listen<TrayPopoverConfig>("tray-config-changed", (e) => cb(e.payload)),
};
