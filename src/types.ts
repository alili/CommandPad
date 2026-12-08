export type PackageManager = "pnpm" | "npm" | "yarn" | "bun";

export interface EnvVar {
  key: string;
  value: string;
}

export interface ProjectScript {
  name: string;
  script: string;
  defaultArgs: string;
  description?: string | null;
}

export interface Project {
  id: string;
  name: string;
  version?: string | null;
  path: string;
  packageManager: PackageManager;
  scripts: ProjectScript[];
  createdAt: number;
  updatedAt: number;
}

export interface CommandConfig {
  id: string;
  name: string;
  description: string;
  command: string;
  args: string;
  cwd: string;
  useShell: boolean;
  env: EnvVar[];
  color?: string | null;
  projectId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface GlobalShortcutConfig {
  toggleTrayPopover?: string | null;
  cycleTrayScript?: string | null;
  showMainWindow?: string | null;
  stopAll?: string | null;
}

export type AbGroupState = "idle" | "running" | "stopping";

export interface ScriptAbGroup {
  id: string;
  name: string;
  description: string;
  projectId?: string | null;
  cwd: string;
  useShell: boolean;
  env: EnvVar[];
  color?: string | null;
  startCommand: string;
  startArgs: string;
  startLabel: string;
  stopCommand: string;
  stopArgs: string;
  stopLabel: string;
  state: AbGroupState;
  toggleShortcut?: string | null;
  startShortcut?: string | null;
  stopShortcut?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface TrayScriptShortcut {
  id: string;
  shortcut: string;
  targetType: "custom" | "package_script" | "ab_group" | string;
  targetId: string;
}

export interface TrayPopoverConfig {
  showSearch: boolean;
  showAbGroups: boolean;
  showQuickLaunch: boolean;
  inAppCycleKey: string;
  inAppCycleMode: "tab" | "script" | string;
  scriptShortcuts: TrayScriptShortcut[];
}

export interface AppStoreData {
  projects: Project[];
  commands: CommandConfig[];
  notifyOnFinish?: boolean;
  colorLabels?: Record<string, string>;
  shortcuts?: GlobalShortcutConfig;
  scriptGroups?: ScriptAbGroup[];
  trayConfig?: TrayPopoverConfig;
}

export type RunStatus = "running" | "stopped" | "exited" | "failed";

export interface PortInfo {
  port: number;
  host: string;
  protocol: string;
  pid: number;
}

export type LogStream = "stdout" | "stderr" | "system";

export interface LogLine {
  id: number;
  runId: string;
  stream: LogStream;
  content: string;
  timestamp: number;
}

export interface RunInstanceInfo {
  runId: string;
  sourceType: "custom" | "package_script" | string;
  sourceId: string;
  projectId?: string | null;
  projectName?: string | null;
  name: string;
  commandLine: string;
  command: string;
  cwd: string;
  args: string;
  useShell: boolean;
  env: EnvVar[];
  pid?: number | null;
  status: RunStatus;
  exitCode?: number | null;
  startedAt: number;
  endedAt?: number | null;
  cpuUsage: number;
  memoryMb: number;
  processCount: number;
  ports: PortInfo[];
}

export interface StartCommandPayload {
  sourceType: string;
  sourceId: string;
  projectId?: string | null;
  projectName?: string | null;
  name: string;
  command: string;
  args: string;
  cwd: string;
  useShell: boolean;
  env: EnvVar[];
}

export interface DashboardSnapshot {
  runs: RunInstanceInfo[];
  runningCount: number;
  totalPorts: number;
  totalCpu: number;
  totalMemoryMb: number;
  timestamp: number;
}
