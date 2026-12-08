import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import type {
  AppStoreData,
  CommandConfig,
  DashboardSnapshot,
  LogLine,
  PackageManager,
  RunInstanceInfo,
  StartCommandPayload,
} from "./types";
import { api } from "./lib/tauri";
import { Sidebar, type ActiveNav } from "./components/Sidebar";
import { DashboardView } from "./components/DashboardView";
import { ProjectView } from "./components/ProjectView";
import { CustomCommandsView } from "./components/CustomCommandsView";
import { ConsoleDock } from "./components/ConsoleDock";
import { CommandModal } from "./components/CommandModal";
import { RunWithArgsModal } from "./components/RunWithArgsModal";

const EMPTY_SNAPSHOT: DashboardSnapshot = {
  runs: [],
  runningCount: 0,
  totalPorts: 0,
  totalCpu: 0,
  totalMemoryMb: 0,
  timestamp: Date.now(),
};

const MAX_HISTORY_POINTS = 30;
const MAX_FRONTEND_LOGS = 3000;

export function App() {
  const [store, setStore] = useState<AppStoreData>({ projects: [], commands: [] });
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(EMPTY_SNAPSHOT);
  const [activeNav, setActiveNav] = useState<ActiveNav>({ type: "dashboard" });
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("commandpad-theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );
  const lastWidthRef = useRef<number>(
    typeof window !== "undefined" ? window.innerWidth : 1024
  );

  // 实时日志与终端 Tab 状态
  const [logsByRun, setLogsByRun] = useState<Record<string, LogLine[]>>({});
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(true);

  // 资源历史序列（Sparkline）
  const [cpuHistory, setCpuHistory] = useState<Record<string, number[]>>({});
  const [memHistory, setMemHistory] = useState<Record<string, number[]>>({});
  const [globalCpuHistory, setGlobalCpuHistory] = useState<number[]>([]);
  const [globalMemHistory, setGlobalMemHistory] = useState<number[]>([]);

  // 弹窗与提示状态
  const [commandModalOpen, setCommandModalOpen] = useState(false);
  const [editingCommand, setEditingCommand] = useState<CommandConfig | null>(null);
  const [runArgsPayload, setRunArgsPayload] = useState<StartCommandPayload | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const showError = useCallback((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setErrorBanner(msg);
    setTimeout(() => {
      setErrorBanner((prev) => (prev === msg ? null : prev));
    }, 5000);
  }, []);

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const prev = lastWidthRef.current;
      lastWidthRef.current = w;
      if (prev >= 768 && w < 768) {
        setSidebarCollapsed(true);
      } else if (prev < 768 && w >= 768) {
        setSidebarCollapsed(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("commandpad-theme", theme);
  }, [theme]);

  // 初始化加载配置与快照，并订阅后端实时事件
  useEffect(() => {
    let mounted = true;
    const unlisteners: Array<() => void> = [];

    (async () => {
      try {
        const [storeData, snap] = await Promise.all([
          api.getStore(),
          api.getDashboardSnapshot(),
        ]);
        if (!mounted) return;
        setStore(storeData);
        setSnapshot(snap);
      } catch (err) {
        if (mounted) showError(err);
      }

      try {
        const unLog = await api.onLog((line) => {
          if (!mounted) return;
          setLogsByRun((prev) => {
            const existing = prev[line.runId] ?? [];
            const next =
              existing.length >= MAX_FRONTEND_LOGS
                ? [...existing.slice(existing.length - MAX_FRONTEND_LOGS + 1), line]
                : [...existing, line];
            return { ...prev, [line.runId]: next };
          });
        });
        unlisteners.push(unLog);

        const unStatus = await api.onStatus((info) => {
          if (!mounted) return;
          setSnapshot((prev) => {
            const exists = prev.runs.some((r) => r.runId === info.runId);
            const runs = exists
              ? prev.runs.map((r) => (r.runId === info.runId ? info : r))
              : [info, ...prev.runs];
            const runningRuns = runs.filter((r) => r.status === "running");
            const portSet = new Set<number>();
            runningRuns.forEach((r) => r.ports.forEach((p) => portSet.add(p.port)));
            return {
              ...prev,
              runs,
              runningCount: runningRuns.length,
              totalPorts: portSet.size,
            };
          });
        });
        unlisteners.push(unStatus);

        const unMetrics = await api.onMetrics((snap) => {
          if (!mounted) return;
          setSnapshot(snap);
          setGlobalCpuHistory((prev) => [
            ...prev.slice(-(MAX_HISTORY_POINTS - 1)),
            snap.totalCpu,
          ]);
          setGlobalMemHistory((prev) => [
            ...prev.slice(-(MAX_HISTORY_POINTS - 1)),
            snap.totalMemoryMb,
          ]);

          setCpuHistory((prev) => {
            const next = { ...prev };
            for (const run of snap.runs) {
              if (run.status === "running") {
                const arr = next[run.runId] ?? [];
                next[run.runId] = [...arr.slice(-(MAX_HISTORY_POINTS - 1)), run.cpuUsage];
              }
            }
            return next;
          });
          setMemHistory((prev) => {
            const next = { ...prev };
            for (const run of snap.runs) {
              if (run.status === "running") {
                const arr = next[run.runId] ?? [];
                next[run.runId] = [...arr.slice(-(MAX_HISTORY_POINTS - 1)), run.memoryMb];
              }
            }
            return next;
          });
        });
        unlisteners.push(unMetrics);
      } catch (err) {
        if (mounted) showError(err);
      }
    })();

    return () => {
      mounted = false;
      unlisteners.forEach((fn) => fn());
    };
  }, [showError]);

  const runsById = useMemo(() => {
    const map: Record<string, RunInstanceInfo> = {};
    for (const r of snapshot.runs) {
      map[r.runId] = r;
    }
    return map;
  }, [snapshot.runs]);

  const openConsoleTab = useCallback(async (runId: string) => {
    setOpenTabs((prev) => (prev.includes(runId) ? prev : [...prev, runId]));
    setActiveRunId(runId);
    setConsoleOpen(true);

    setLogsByRun((prev) => {
      if (prev[runId] && prev[runId].length > 0) return prev;
      api
        .getRunLogs(runId)
        .then((lines) => {
          setLogsByRun((curr) => ({ ...curr, [runId]: lines }));
        })
        .catch(() => {});
      return prev;
    });
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    api
      .onFocusRunConsole((runId) => {
        setActiveNav({ type: "dashboard" });
        openConsoleTab(runId);
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [openConsoleTab]);

  const handleCloseTab = (runId: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((id) => id !== runId);
      if (activeRunId === runId) {
        setActiveRunId(next.length > 0 ? next[next.length - 1] : null);
      }
      return next;
    });
  };

  // 项目管理
  const handleImportProject = async () => {
    try {
      const dir = await api.pickDirectory("选择包含 package.json 的项目文件夹");
      if (!dir) return;
      const proj = await api.addProject(dir);
      setStore((prev) => {
        const exists = prev.projects.some((p) => p.id === proj.id);
        const projects = exists
          ? prev.projects.map((p) => (p.id === proj.id ? proj : p))
          : [...prev.projects, proj];
        return { ...prev, projects };
      });
      setActiveNav({ type: "project", projectId: proj.id });
    } catch (err) {
      showError(err);
    }
  };

  const handleRefreshProject = async (projectId: string) => {
    try {
      const updated = await api.refreshProject(projectId);
      setStore((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === projectId ? updated : p)),
      }));
    } catch (err) {
      showError(err);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await api.deleteProject(projectId);
      setStore((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
      }));
      if (activeNav.type === "project" && activeNav.projectId === projectId) {
        setActiveNav({ type: "dashboard" });
      }
    } catch (err) {
      showError(err);
    }
  };

  const handleChangePm = async (projectId: string, pm: PackageManager) => {
    try {
      const updated = await api.updateProjectPm(projectId, pm);
      setStore((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === projectId ? updated : p)),
      }));
    } catch (err) {
      showError(err);
    }
  };

  const handleSaveDefaultArgs = async (
    projectId: string,
    scriptName: string,
    defaultArgs: string
  ) => {
    try {
      const updated = await api.updateScriptDefaultArgs(projectId, scriptName, defaultArgs);
      setStore((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === projectId ? updated : p)),
      }));
    } catch (err) {
      showError(err);
    }
  };

  // 自定义指令管理
  const handleSaveCommand = async (cmd: CommandConfig) => {
    const saved = await api.saveCommand(cmd);
    setStore((prev) => {
      const exists = prev.commands.some((c) => c.id === saved.id);
      const commands = exists
        ? prev.commands.map((c) => (c.id === saved.id ? saved : c))
        : [...prev.commands, saved];
      return { ...prev, commands };
    });
  };

  const handleDeleteCommand = async (commandId: string) => {
    try {
      await api.deleteCommand(commandId);
      setStore((prev) => ({
        ...prev,
        commands: prev.commands.filter((c) => c.id !== commandId),
      }));
    } catch (err) {
      showError(err);
    }
  };

  const handleDuplicateCommand = async (cmd: CommandConfig) => {
    try {
      await handleSaveCommand({
        ...cmd,
        id: "",
        name: `${cmd.name} (副本)`,
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleUpdateCommandColor = async (
    cmd: CommandConfig,
    color: string | null
  ) => {
    try {
      await handleSaveCommand({
        ...cmd,
        color,
      });
    } catch (err) {
      showError(err);
    }
  };

  // 进程启动 / 停止 / 重启
  const handleStartCommand = async (payload: StartCommandPayload) => {
    try {
      const info = await api.startCommand(payload);
      await openConsoleTab(info.runId);
    } catch (err) {
      showError(err);
    }
  };

  const handleStopRun = async (runId: string) => {
    try {
      await api.stopCommand(runId);
    } catch (err) {
      showError(err);
    }
  };

  const handleStopAll = async () => {
    try {
      await api.stopAllCommands();
    } catch (err) {
      showError(err);
    }
  };

  const handleRestartRun = async (run: RunInstanceInfo) => {
    try {
      if (run.status === "running") {
        await api.stopCommand(run.runId);
      }
      await handleStartCommand({
        sourceType: run.sourceType,
        sourceId: run.sourceId,
        projectId: run.projectId ?? null,
        projectName: run.projectName ?? null,
        name: run.name,
        command: run.command,
        args: run.args,
        cwd: run.cwd,
        useShell: run.useShell,
        env: run.env,
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleRemoveRun = async (runId: string) => {
    try {
      await api.removeRun(runId);
      setSnapshot((prev) => ({
        ...prev,
        runs: prev.runs.filter((r) => r.runId !== runId),
      }));
      handleCloseTab(runId);
    } catch (err) {
      showError(err);
    }
  };

  const handleClearFinished = async () => {
    try {
      await api.clearFinishedRuns();
      const snap = await api.getDashboardSnapshot();
      setSnapshot(snap);
      setOpenTabs((prev) => prev.filter((id) => snap.runs.some((r) => r.runId === id)));
    } catch (err) {
      showError(err);
    }
  };

  const handleClearLogs = async (runId: string) => {
    try {
      await api.clearRunLogs(runId);
      setLogsByRun((prev) => ({ ...prev, [runId]: [] }));
    } catch (err) {
      showError(err);
    }
  };

  const handleSendStdin = async (runId: string, input: string) => {
    try {
      await api.sendStdin(runId, input);
    } catch (err) {
      showError(err);
    }
  };

  const handleToggleNotify = async () => {
    const next = !(store.notifyOnFinish ?? true);
    try {
      const saved = await api.setNotifyOnFinish(next);
      setStore((prev) => ({ ...prev, notifyOnFinish: saved }));
    } catch (err) {
      showError(err);
    }
  };

  const selectedProject =
    activeNav.type === "project"
      ? store.projects.find((p) => p.id === activeNav.projectId)
      : undefined;

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[var(--cp-bg-canvas)] text-[var(--cp-text-primary)]">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        projects={store.projects}
        customCount={store.commands.length}
        runs={snapshot.runs}
        onImportProject={handleImportProject}
        onRefreshProject={handleRefreshProject}
        onDeleteProject={handleDeleteProject}
        onNewCommand={() => {
          setEditingCommand(null);
          setCommandModalOpen(true);
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        notifyOnFinish={store.notifyOnFinish ?? true}
        onToggleNotify={handleToggleNotify}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
      />

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
        {errorBanner && (
          <div className="mx-3 mt-2.5 px-3.5 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-3 text-xs text-rose-600 dark:text-rose-300 shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span className="truncate">{errorBanner}</span>
            </div>
            <button
              onClick={() => setErrorBanner(null)}
              className="p-1 rounded-md hover:bg-rose-500/15 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 min-h-0 overflow-hidden">
          {activeNav.type === "dashboard" && (
            <DashboardView
              snapshot={snapshot}
              cpuHistory={cpuHistory}
              memHistory={memHistory}
              globalCpuHistory={globalCpuHistory}
              globalMemHistory={globalMemHistory}
              onOpenConsole={openConsoleTab}
              onStopRun={handleStopRun}
              onStopAll={handleStopAll}
              onRestartRun={handleRestartRun}
              onRemoveRun={handleRemoveRun}
              onClearFinished={handleClearFinished}
            />
          )}

          {activeNav.type === "custom" && (
            <CustomCommandsView
              commands={store.commands}
              runs={snapshot.runs}
              onNewCommand={() => {
                setEditingCommand(null);
                setCommandModalOpen(true);
              }}
              onEditCommand={(cmd) => {
                setEditingCommand(cmd);
                setCommandModalOpen(true);
              }}
              onDuplicateCommand={handleDuplicateCommand}
              onDeleteCommand={handleDeleteCommand}
              onUpdateCommandColor={handleUpdateCommandColor}
              onRunCommand={handleStartCommand}
              onRunWithArgs={(payload) => setRunArgsPayload(payload)}
              onStopRun={handleStopRun}
              onOpenConsole={openConsoleTab}
            />
          )}

          {activeNav.type === "project" && selectedProject && (
            <ProjectView
              project={selectedProject}
              runs={snapshot.runs}
              onRefresh={handleRefreshProject}
              onDelete={handleDeleteProject}
              onChangePm={handleChangePm}
              onSaveDefaultArgs={handleSaveDefaultArgs}
              onRunScript={handleStartCommand}
              onStopRun={handleStopRun}
              onOpenConsole={openConsoleTab}
            />
          )}
        </main>

        <ConsoleDock
          openTabs={openTabs}
          activeRunId={activeRunId}
          runsById={runsById}
          logsByRun={logsByRun}
          isOpen={consoleOpen}
          theme={theme}
          onToggleOpen={() => setConsoleOpen((v) => !v)}
          onSelectTab={(id) => setActiveRunId(id)}
          onCloseTab={handleCloseTab}
          onClearLogs={handleClearLogs}
          onStopRun={handleStopRun}
          onRestartRun={handleRestartRun}
          onSendStdin={handleSendStdin}
          onQuickSaveCommand={async (cmd) => {
            try {
              await handleSaveCommand(cmd);
            } catch (err) {
              showError(err);
              throw err;
            }
          }}
        />
      </div>

      <CommandModal
        open={commandModalOpen}
        initial={editingCommand}
        onClose={() => setCommandModalOpen(false)}
        onSave={handleSaveCommand}
      />

      <RunWithArgsModal
        payload={runArgsPayload}
        onClose={() => setRunArgsPayload(null)}
        onConfirm={handleStartCommand}
      />
    </div>
  );
}

export default App;
