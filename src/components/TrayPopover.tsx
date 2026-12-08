import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ExternalLink,
  FolderGit2,
  LayoutGrid,
  Play,
  Power,
  Search,
  Square,
  Terminal,
  XCircle,
} from "lucide-react";
import type { AppStoreData, DashboardSnapshot, PortInfo, StartCommandPayload } from "../types";
import { api } from "../lib/tauri";
import { getCommandColor } from "../lib/commandColors";
import { formatCpu, formatDuration, formatMemory } from "../lib/format";

const EMPTY_SNAPSHOT: DashboardSnapshot = {
  runs: [],
  runningCount: 0,
  totalPorts: 0,
  totalCpu: 0,
  totalMemoryMb: 0,
  timestamp: Date.now(),
};

export const TrayPopover: React.FC = () => {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(EMPTY_SNAPSHOT);
  const [store, setStore] = useState<AppStoreData>({ projects: [], commands: [] });
  const [tab, setTab] = useState<"running" | "launch">("running");
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());

  // 同步主窗口的主题设置
  useEffect(() => {
    const syncTheme = () => {
      const saved = localStorage.getItem("commandpad-theme");
      if (saved === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    };
    syncTheme();
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  // 拉取初始状态与订阅实时事件
  useEffect(() => {
    let mounted = true;
    const unlisteners: Array<() => void> = [];

    const reloadAll = async () => {
      try {
        const [snap, st] = await Promise.all([
          api.getDashboardSnapshot(),
          api.getStore(),
        ]);
        if (!mounted) return;
        setSnapshot(snap);
        setStore(st);
      } catch {
        // ignore
      }
    };

    reloadAll();

    const onFocus = () => {
      reloadAll();
      const saved = localStorage.getItem("commandpad-theme");
      if (saved === "dark") document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
    };
    window.addEventListener("focus", onFocus);

    (async () => {
      try {
        const unStatus = await api.onStatus(() => {
          api.getDashboardSnapshot().then((snap) => mounted && setSnapshot(snap));
        });
        const unMetrics = await api.onMetrics((snap) => {
          if (mounted) setSnapshot(snap);
        });
        unlisteners.push(unStatus, unMetrics);
      } catch {
        // ignore
      }
    })();

    return () => {
      mounted = false;
      window.removeEventListener("focus", onFocus);
      unlisteners.forEach((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (snapshot.runningCount === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [snapshot.runningCount]);

  const runningRuns = useMemo(
    () => snapshot.runs.filter((r) => r.status === "running"),
    [snapshot.runs]
  );

  const commandColorMap = useMemo(() => {
    const map = new Map<string, NonNullable<ReturnType<typeof getCommandColor>>>();
    for (const cmd of store.commands) {
      const preset = getCommandColor(cmd.color);
      if (preset) map.set(cmd.id, preset);
    }
    return map;
  }, [store.commands]);

  const quickItems = useMemo(() => {
    const items: Array<{
      key: string;
      label: string;
      sub: string;
      payload: StartCommandPayload;
      isProject: boolean;
      color?: string | null;
    }> = [];

    for (const cmd of store.commands) {
      items.push({
        key: `cmd-${cmd.id}`,
        label: cmd.name,
        sub: [cmd.command, cmd.args].filter(Boolean).join(" "),
        isProject: false,
        color: cmd.color ?? null,
        payload: {
          sourceType: "custom",
          sourceId: cmd.id,
          projectId: cmd.projectId ?? null,
          projectName: null,
          name: cmd.name,
          command: cmd.command,
          args: cmd.args,
          cwd: cmd.cwd,
          useShell: cmd.useShell,
          env: cmd.env,
        },
      });
    }

    for (const proj of store.projects) {
      for (const s of proj.scripts) {
        const pm = proj.packageManager;
        const baseCmd =
          pm === "yarn"
            ? `yarn ${s.name}`
            : pm === "pnpm"
            ? `pnpm run ${s.name}`
            : pm === "bun"
            ? `bun run ${s.name}`
            : `npm run ${s.name}`;
        const args =
          pm === "npm" && s.defaultArgs.trim()
            ? `-- ${s.defaultArgs.trim()}`
            : s.defaultArgs.trim();
        items.push({
          key: `proj-${proj.id}-${s.name}`,
          label: `${proj.name}:${s.name}`,
          sub: s.script,
          isProject: true,
          payload: {
            sourceType: "package_script",
            sourceId: `${proj.id}::${s.name}`,
            projectId: proj.id,
            projectName: proj.name,
            name: `${proj.name}:${s.name}`,
            command: baseCmd,
            args,
            cwd: proj.path,
            useShell: true,
            env: [],
          },
        });
      }
    }

    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)
    );
  }, [store, query]);

  const handleOpenPort = async (p: PortInfo) => {
    const host = p.host === "::1" ? "[::1]" : p.host || "localhost";
    try {
      await api.openExternalUrl(`http://${host}:${p.port}`);
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--cp-bg-canvas)] text-[var(--cp-text-primary)] border border-[var(--cp-border-default)] select-none">
      {/* 顶栏 */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)] shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[var(--cp-accent)] text-white font-mono text-[10px] font-bold flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
            &gt;_
          </span>
          <span className="text-xs font-semibold tracking-tight">CommandPad</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--cp-text-muted)]">
          <span>CPU {formatCpu(snapshot.totalCpu)}</span>
          <span className="text-[var(--cp-text-faint)]">·</span>
          <span>{formatMemory(snapshot.totalMemoryMb)}</span>
        </div>
      </div>

      {/* 切换条 */}
      <div className="h-9 px-2.5 flex items-center justify-between border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-surface)] shrink-0">
        <div className="flex items-center gap-1 text-[11px]">
          <button
            onClick={() => setTab("running")}
            className={`px-2 py-1 rounded-md font-medium tabular-nums flex items-center gap-1 transition-colors ${
              tab === "running"
                ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)]"
                : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
            }`}
          >
            <Activity className="w-3 h-3" />
            运行中 ({runningRuns.length})
          </button>
          <button
            onClick={() => setTab("launch")}
            className={`px-2 py-1 rounded-md font-medium tabular-nums flex items-center gap-1 transition-colors ${
              tab === "launch"
                ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)]"
                : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
            }`}
          >
            <Play className="w-3 h-3" />
            快捷启动 ({quickItems.length})
          </button>
        </div>

        {snapshot.totalPorts > 0 && (
          <span className="text-[11px] font-mono tabular-nums text-[var(--cp-accent-text)]">
            {snapshot.totalPorts} 端口
          </span>
        )}
      </div>

      {/* 列表内容区 */}
      <div className="flex-1 overflow-y-auto">
        {tab === "running" ? (
          runningRuns.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-9 h-9 rounded-lg bg-[var(--cp-bg-surface)] border border-[var(--cp-border-subtle)] flex items-center justify-center mb-2">
                <Terminal className="w-4 h-4 text-[var(--cp-text-muted)]" />
              </div>
              <div className="text-xs font-medium text-[var(--cp-text-secondary)]">
                暂无运行中的指令
              </div>
              <button
                onClick={() => setTab("launch")}
                className="mt-2 text-[11px] text-[var(--cp-accent-text)] hover:underline"
              >
                去快捷启动 →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--cp-border-subtle)]">
              {runningRuns.map((run) => {
                const colorPreset =
                  run.sourceType === "custom"
                    ? commandColorMap.get(run.sourceId) ?? null
                    : null;
                return (
                  <div
                    key={run.runId}
                    className={`relative px-3 py-2.5 hover:bg-[var(--cp-bg-elevated)]/65 transition-colors ${
                      colorPreset ? colorPreset.tintClass : ""
                    }`}
                  >
                    {colorPreset && (
                      <span
                        className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full ${colorPreset.barClass}`}
                      />
                    )}
                    <div className={colorPreset ? "pl-1.5" : ""}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                          {colorPreset && (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${colorPreset.dotClass}`}
                            />
                          )}
                          <span className="text-xs font-medium truncate">{run.name}</span>
                          {colorPreset && (
                            <span
                              className={`inline-flex items-center px-1.5 py-0 rounded border text-[10px] font-medium shrink-0 ${colorPreset.badgeClass}`}
                            >
                              {colorPreset.label}
                            </span>
                          )}
                          <span className="text-[10px] font-mono tabular-nums text-[var(--cp-text-faint)] shrink-0">
                            {formatDuration(run.startedAt, null, now)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => api.showMainWindow(run.runId)}
                            title="在主窗口控制台查看"
                            className="p-1 rounded-md hover:bg-[var(--cp-bg-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] transition-colors"
                          >
                            <Terminal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => api.stopCommand(run.runId)}
                            title="停止"
                            className="p-1 rounded-md hover:bg-rose-500/15 text-rose-500 transition-colors"
                          >
                            <Square className="w-3 h-3 fill-current" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                        <div className="flex items-center gap-1 flex-wrap">
                          {run.ports.length === 0 ? (
                            <span className="text-[var(--cp-text-faint)]">无监听端口</span>
                          ) : (
                            run.ports.map((p) => (
                              <button
                                key={p.port}
                                onClick={() => handleOpenPort(p)}
                                className="px-1.5 py-0.5 rounded bg-[var(--cp-accent-soft)] border border-[var(--cp-accent-border)] text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft-hover)] inline-flex items-center gap-0.5 transition-colors"
                              >
                                :{p.port}
                                <ExternalLink className="w-2.5 h-2.5 opacity-75" />
                              </button>
                            ))
                          )}
                        </div>
                        <div className="text-[var(--cp-text-muted)] shrink-0">
                          {formatCpu(run.cpuUsage)} · {formatMemory(run.memoryMb)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="flex flex-col h-full">
            <div className="p-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-surface)]">
              <div className="relative">
                <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索项目脚本或自定义指令..."
                  className="w-full pl-7 pr-2.5 py-1 rounded-md text-[11px] bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none focus:border-[var(--cp-accent)]"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--cp-border-subtle)]">
              {quickItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--cp-text-muted)]">
                  没有可启动的指令
                </div>
              ) : (
                quickItems.map((item) => {
                  const colorPreset = getCommandColor(item.color);
                  return (
                    <div
                      key={item.key}
                      className={`relative px-3 py-2 hover:bg-[var(--cp-bg-elevated)]/65 flex items-center justify-between gap-2 transition-colors ${
                        colorPreset ? colorPreset.tintClass : ""
                      }`}
                    >
                      {colorPreset && (
                        <span
                          className={`absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full ${colorPreset.barClass}`}
                        />
                      )}
                      <div className={`min-w-0 ${colorPreset ? "pl-1.5" : ""}`}>
                        <div className="flex items-center gap-1.5">
                          {item.isProject ? (
                            <FolderGit2 className="w-3 h-3 text-[var(--cp-accent-text)] shrink-0" />
                          ) : (
                            <Terminal className="w-3 h-3 text-[var(--cp-text-muted)] shrink-0" />
                          )}
                          {colorPreset && (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${colorPreset.dotClass}`}
                            />
                          )}
                          <span className="text-xs font-medium truncate">{item.label}</span>
                          {colorPreset && (
                            <span
                              className={`inline-flex items-center px-1.5 py-0 rounded border text-[10px] font-medium shrink-0 ${colorPreset.badgeClass}`}
                            >
                              {colorPreset.label}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--cp-text-muted)] truncate pl-4.5">
                          {item.sub}
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          await api.startCommand(item.payload);
                          setTab("running");
                        }}
                        className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white shrink-0 flex items-center gap-1 transition-colors"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        运行
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* 底栏 */}
      <div className="h-9 px-2.5 border-t border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)] flex items-center justify-between shrink-0 text-[11px]">
        <div>
          {runningRuns.length > 0 && (
            <button
              onClick={() => api.stopAllCommands()}
              className="px-2 py-1 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 flex items-center gap-1 transition-colors"
            >
              <XCircle className="w-3 h-3" />
              全部停止
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => api.showMainWindow()}
            className="px-2 py-1 rounded-md text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] flex items-center gap-1 font-medium transition-colors"
          >
            <LayoutGrid className="w-3 h-3" />
            打开主界面
          </button>
          <button
            onClick={() => api.quitApp()}
            title="退出 CommandPad"
            className="px-2 py-1 rounded-md text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/12 flex items-center gap-1 transition-colors"
          >
            <Power className="w-3 h-3" />
            退出
          </button>
        </div>
      </div>
    </div>
  );
};
