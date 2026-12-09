import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ExternalLink,
  FolderGit2,
  Layers,
  LayoutGrid,
  Loader2,
  Play,
  Power,
  Search,
  Square,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import type {
  AppStoreData,
  DashboardSnapshot,
  PortInfo,
  RunInstanceInfo,
  ScriptAbGroup,
  StartCommandPayload,
  TrayPopoverConfig,
} from "../types";
import { api } from "../lib/tauri";
import { getCommandColor } from "../lib/commandColors";
import { formatCpu, formatDuration, formatMemory } from "../lib/format";
import { formatShortcutDisplay } from "./ShortcutRecorder";

const EMPTY_SNAPSHOT: DashboardSnapshot = {
  runs: [],
  runningCount: 0,
  totalPorts: 0,
  totalCpu: 0,
  totalMemoryMb: 0,
  timestamp: Date.now(),
};

const DEFAULT_TRAY_CONFIG: TrayPopoverConfig = {
  showSearch: true,
  showAbGroups: true,
  showQuickLaunch: true,
  inAppCycleKey: "Tab",
  inAppCycleMode: "tab",
  scriptShortcuts: [],
};

type PopoverTab = "running" | "launch";

function eventToShortcutString(e: KeyboardEvent): string | null {
  const modifierCodes = new Set([
    "MetaLeft",
    "MetaRight",
    "ControlLeft",
    "ControlRight",
    "AltLeft",
    "AltRight",
    "ShiftLeft",
    "ShiftRight",
  ]);
  if (modifierCodes.has(e.code)) return null;

  let mainKey: string | null = null;
  if (e.code.startsWith("Key") && e.code.length === 4) {
    mainKey = e.code.slice(3).toUpperCase();
  } else if (e.code.startsWith("Digit") && e.code.length === 6) {
    mainKey = e.code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/.test(e.code)) {
    mainKey = e.code;
  } else {
    const map: Record<string, string> = {
      Space: "Space",
      Enter: "Enter",
      Tab: "Tab",
      Backspace: "Backspace",
      ArrowUp: "Up",
      ArrowDown: "Down",
      ArrowLeft: "Left",
      ArrowRight: "Right",
      Minus: "-",
      Equal: "=",
      BracketLeft: "[",
      BracketRight: "]",
      Backslash: "\\",
      Semicolon: ";",
      Quote: "'",
      Comma: ",",
      Period: ".",
      Slash: "/",
      Backquote: "`",
    };
    mainKey = map[e.code] ?? (e.key.length === 1 ? e.key.toUpperCase() : null);
  }
  if (!mainKey) return null;

  const parts: string[] = [];
  if (e.metaKey && e.ctrlKey) {
    parts.push("Control", "Super");
  } else if (e.metaKey || e.ctrlKey) {
    parts.push("CommandOrControl");
  }
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(mainKey);
  return parts.join("+");
}

function fuzzyScore(text: string, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const t = text.toLowerCase();

  const exactIdx = t.indexOf(q);
  if (exactIdx !== -1) {
    return 1000 - exactIdx * 2 - (t.length - q.length) * 0.1;
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((tok) => t.includes(tok))) {
    return 700 - t.length * 0.2;
  }

  let ti = 0;
  let score = 0;
  let consecutive = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    if (ch === " ") continue;
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    if (found === ti) {
      consecutive += 1;
      score += 15 + consecutive * 5;
    } else {
      consecutive = 0;
      score += Math.max(1, 10 - (found - ti));
    }
    ti = found + 1;
  }
  return score;
}

type LaunchListItem =
  | {
      kind: "ab_group";
      key: string;
      group: ScriptAbGroup;
    }
  | {
      kind: "command";
      key: string;
      label: string;
      sub: string;
      payload: StartCommandPayload;
      isProject: boolean;
      color?: string | null;
    };

type SearchResultItem =
  | {
      kind: "running";
      key: string;
      score: number;
      run: RunInstanceInfo;
    }
  | {
      kind: "ab_group";
      key: string;
      score: number;
      group: ScriptAbGroup;
    }
  | {
      kind: "command";
      key: string;
      score: number;
      label: string;
      sub: string;
      payload: StartCommandPayload;
      isProject: boolean;
      color?: string | null;
    }
  | {
      kind: "kill_port";
      key: string;
      score: number;
      port: number;
    };

export const TrayPopover: React.FC = () => {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(EMPTY_SNAPSHOT);
  const [store, setStore] = useState<AppStoreData>({ projects: [], commands: [] });
  const [tab, setTab] = useState<PopoverTab>("launch");
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [activeTrayRunId, setActiveTrayRunId] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [portNotice, setPortNotice] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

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

  const focusSearchInput = useCallback(() => {
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, []);

  // 拉取初始状态与订阅实时事件
  useEffect(() => {
    let mounted = true;
    const unlisteners: Array<() => void> = [];

    const reloadAll = async () => {
      try {
        const [snap, st, trayRunId] = await Promise.all([
          api.getDashboardSnapshot(),
          api.getStore(),
          api.getTrayActiveRun(),
        ]);
        if (!mounted) return;
        setSnapshot(snap);
        setStore(st);
        setActiveTrayRunId(trayRunId);
      } catch {
        // ignore
      }
    };

    reloadAll();

    const onFocus = () => {
      reloadAll();
      focusSearchInput();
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
        const unGroups = await api.onScriptGroupsChanged((groups) => {
          if (mounted) setStore((prev) => ({ ...prev, scriptGroups: groups }));
        });
        const unTrayRun = await api.onTrayActiveScriptChanged((runId) => {
          if (mounted) setActiveTrayRunId(runId);
        });
        const unCycleItem = await api.onTrayCycleItem(() => {
          if (!mounted) return;
          setSelectedIndex((prev) => prev + 1);
        });
        const unShown = await api.onTrayPopoverShown(() => {
          if (!mounted) return;
          setQuery("");
          setTab("launch");
          setSelectedIndex(0);
          focusSearchInput();
        });
        const unTrayConfig = await api.onTrayConfigChanged((trayConfig) => {
          if (mounted) setStore((prev) => ({ ...prev, trayConfig }));
        });
        unlisteners.push(
          unStatus,
          unMetrics,
          unGroups,
          unTrayRun,
          unCycleItem,
          unShown,
          unTrayConfig
        );
      } catch {
        // ignore
      }
    })();

    return () => {
      mounted = false;
      window.removeEventListener("focus", onFocus);
      unlisteners.forEach((fn) => fn());
    };
  }, [focusSearchInput]);

  useEffect(() => {
    if (snapshot.runningCount === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [snapshot.runningCount]);

  const runningRuns = useMemo(
    () => snapshot.runs.filter((r) => r.status === "running"),
    [snapshot.runs]
  );

  const scriptGroups = useMemo(() => store.scriptGroups ?? [], [store.scriptGroups]);
  const trayConfig = useMemo(
    () => store.trayConfig ?? DEFAULT_TRAY_CONFIG,
    [store.trayConfig]
  );

  const visibleTabs = useMemo<PopoverTab[]>(() => {
    const tabs: PopoverTab[] = [];
    if (trayConfig.showQuickLaunch) tabs.push("launch");
    tabs.push("running");
    return tabs;
  }, [trayConfig.showQuickLaunch]);

  useEffect(() => {
    if (!visibleTabs.includes(tab)) {
      setTab("running");
      setSelectedIndex(0);
    }
  }, [visibleTabs, tab]);

  const commandColorMap = useMemo(() => {
    const map = new Map<string, NonNullable<ReturnType<typeof getCommandColor>>>();
    for (const cmd of store.commands) {
      const preset = getCommandColor(cmd.color);
      if (preset) map.set(cmd.id, preset);
    }
    return map;
  }, [store.commands]);

  // 合并普通自定义指令、AB 指令和项目脚本到「启动」列表
  const launchItems = useMemo<LaunchListItem[]>(() => {
    const items: LaunchListItem[] = [];

    for (const group of scriptGroups) {
      items.push({
        kind: "ab_group",
        key: `ab-${group.id}`,
        group,
      });
    }

    for (const cmd of store.commands) {
      items.push({
        kind: "command",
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
          kind: "command",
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

    return items;
  }, [scriptGroups, store.commands, store.projects]);

  const isSearching = query.trim().length > 0;

  const searchResults = useMemo<SearchResultItem[]>(() => {
    const q = query.trim();
    if (!q) return [];

    const results: SearchResultItem[] = [];

    const portMatch = q.match(/^(?:kill\s+|:)?(\d{1,5})$/i);
    if (portMatch) {
      const portNum = Number(portMatch[1]);
      if (portNum >= 1 && portNum <= 65535) {
        results.push({
          kind: "kill_port",
          key: `kill-port-${portNum}`,
          score: 1500,
          port: portNum,
        });
      }
    }

    for (const run of runningRuns) {
      const s1 = fuzzyScore(run.name, q);
      const s2 = fuzzyScore(run.commandLine, q);
      const score = Math.max(s1, s2 * 0.8);
      if (score >= 0) {
        results.push({
          kind: "running",
          key: `run-${run.runId}`,
          score: score + 200,
          run,
        });
      }
    }

    for (const item of launchItems) {
      if (item.kind === "ab_group") {
        const s1 = fuzzyScore(item.group.name, q);
        const s2 = fuzzyScore(item.group.description, q);
        const s3 = fuzzyScore(item.group.startCommand, q);
        const score = Math.max(s1, s2 * 0.7, s3 * 0.7);
        if (score >= 0) {
          results.push({
            kind: "ab_group",
            key: item.key,
            score: score + 100,
            group: item.group,
          });
        }
      } else {
        const s1 = fuzzyScore(item.label, q);
        const s2 = fuzzyScore(item.sub, q);
        const score = Math.max(s1, s2 * 0.8);
        if (score >= 0) {
          results.push({
            kind: "command",
            key: item.key,
            score,
            label: item.label,
            sub: item.sub,
            payload: item.payload,
            isProject: item.isProject,
            color: item.color,
          });
        }
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results;
  }, [query, runningRuns, launchItems]);

  const currentListLen = isSearching
    ? searchResults.length
    : tab === "running"
    ? runningRuns.length
    : launchItems.length;

  useEffect(() => {
    if (currentListLen === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= currentListLen) {
      setSelectedIndex(selectedIndex % currentListLen);
    }
  }, [currentListLen, selectedIndex]);

  useEffect(() => {
    if (!isSearching && tab === "running" && activeTrayRunId) {
      const idx = runningRuns.findIndex((r) => r.runId === activeTrayRunId);
      if (idx >= 0) {
        setSelectedIndex(idx);
      }
    }
  }, [isSearching, tab, activeTrayRunId, runningRuns]);

  useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, tab, isSearching]);

  // 键盘导航与弹窗内快捷键
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isInputFocused = document.activeElement === searchInputRef.current;

      if (e.key === "Escape") {
        e.preventDefault();
        if (query.trim()) {
          setQuery("");
          setSelectedIndex(0);
        } else {
          api.hideTrayPopover();
        }
        return;
      }

      const pressedCombo = eventToShortcutString(e);
      const hasModifier = e.metaKey || e.ctrlKey || e.altKey;

      // 1. 弹窗后执行脚本的应用内快捷键
      if (pressedCombo) {
        const matchedBinding = trayConfig.scriptShortcuts.find(
          (item) => item.shortcut === pressedCombo
        );
        if (matchedBinding && (hasModifier || !isInputFocused)) {
          e.preventDefault();
          if (matchedBinding.targetType === "ab_group") {
            api.toggleAbGroup(matchedBinding.targetId);
          } else {
            const existingRun = runningRuns.find(
              (r) =>
                r.sourceType === matchedBinding.targetType &&
                r.sourceId === matchedBinding.targetId
            );
            if (existingRun) {
              api.stopCommand(existingRun.runId);
            } else {
              const found = launchItems.find(
                (q): q is Extract<LaunchListItem, { kind: "command" }> =>
                  q.kind === "command" &&
                  q.payload.sourceType === matchedBinding.targetType &&
                  q.payload.sourceId === matchedBinding.targetId
              );
              if (found) {
                api.startCommand(found.payload).then(() => {
                  setQuery("");
                  setTab("running");
                  setSelectedIndex(0);
                });
              }
            }
          }
          return;
        }
      }

      // 2. 轮换键（默认 Tab）
      const cycleKey = trayConfig.inAppCycleKey || "Tab";
      const isCycleHit =
        (cycleKey === "Tab" && e.key === "Tab") ||
        (pressedCombo !== null && pressedCombo === cycleKey);

      if (isCycleHit) {
        e.preventDefault();
        if (trayConfig.inAppCycleMode === "script") {
          api.cycleTrayScript();
        } else {
          if (isSearching) {
            setQuery("");
          }
          const curIdx = visibleTabs.indexOf(tab);
          const nextIdx = e.shiftKey
            ? (curIdx - 1 + visibleTabs.length) % visibleTabs.length
            : (curIdx + 1) % visibleTabs.length;
          setTab(visibleTabs[nextIdx] ?? "running");
          setSelectedIndex(0);
        }
        return;
      }

      if (!isSearching && !isInputFocused && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        const curIdx = visibleTabs.indexOf(tab);
        const nextIdx =
          e.key === "ArrowLeft"
            ? (curIdx - 1 + visibleTabs.length) % visibleTabs.length
            : (curIdx + 1) % visibleTabs.length;
        setTab(visibleTabs[nextIdx] ?? "running");
        setSelectedIndex(0);
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (currentListLen === 0) return;
        e.preventDefault();
        const nextIdx =
          e.key === "ArrowDown"
            ? (selectedIndex + 1) % currentListLen
            : (selectedIndex - 1 + currentListLen) % currentListLen;
        setSelectedIndex(nextIdx);
        if (!isSearching && tab === "running" && runningRuns[nextIdx]) {
          api.setTrayActiveRun(runningRuns[nextIdx].runId);
        } else if (isSearching && searchResults[nextIdx]?.kind === "running") {
          api.setTrayActiveRun(searchResults[nextIdx].run.runId);
        }
        return;
      }

      if (e.key === "Enter" || (!isInputFocused && e.key === " ")) {
        if (currentListLen === 0) return;
        e.preventDefault();

        if (isSearching) {
          const hit = searchResults[selectedIndex];
          if (!hit) return;
          if (hit.kind === "running") {
            if (e.shiftKey) {
              api.showMainWindow(hit.run.runId);
            } else {
              api.stopCommand(hit.run.runId);
            }
          } else if (hit.kind === "ab_group") {
            api.toggleAbGroup(hit.group.id);
          } else if (hit.kind === "command") {
            api.startCommand(hit.payload).then(() => {
              setQuery("");
              setTab("running");
              setSelectedIndex(0);
            });
          } else if (hit.kind === "kill_port") {
            api
              .killPort(hit.port)
              .then((pids) => {
                setPortNotice(`已释放 :${hit.port} (PID: ${pids.join(", ")})`);
                setTimeout(() => setPortNotice(null), 3500);
                setQuery("");
                setSelectedIndex(0);
              })
              .catch((err) => {
                setPortNotice(err instanceof Error ? err.message : String(err));
                setTimeout(() => setPortNotice(null), 3500);
              });
          }
          return;
        }

        if (tab === "running") {
          const run = runningRuns[selectedIndex];
          if (!run) return;
          if (e.shiftKey) {
            api.showMainWindow(run.runId);
          } else {
            api.stopCommand(run.runId);
          }
        } else if (tab === "launch") {
          const item = launchItems[selectedIndex];
          if (!item) return;
          if (item.kind === "ab_group") {
            api.toggleAbGroup(item.group.id);
          } else {
            api.startCommand(item.payload).then(() => setTab("running"));
          }
        }
        return;
      }

      if (!isInputFocused && !isSearching && tab === "running" && (e.key === "o" || e.key === "O")) {
        const run = runningRuns[selectedIndex];
        if (run) {
          e.preventDefault();
          api.showMainWindow(run.runId);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    tab,
    query,
    isSearching,
    searchResults,
    currentListLen,
    selectedIndex,
    runningRuns,
    launchItems,
    trayConfig,
    visibleTabs,
  ]);

  const handleOpenPort = async (p: PortInfo) => {
    const host = p.host === "::1" ? "[::1]" : p.host || "localhost";
    try {
      await api.openExternalUrl(`http://${host}:${p.port}`);
    } catch {
      // ignore
    }
  };

  const selectedRowClass =
    "bg-[var(--cp-accent-soft)] ring-1 ring-inset ring-[var(--cp-accent)]/70";

  const renderRunningRow = (run: RunInstanceInfo, idx: number, badgeText?: string) => {
    const colorPreset =
      run.sourceType === "custom"
        ? commandColorMap.get(run.sourceId) ?? null
        : null;
    const isTrayActive = activeTrayRunId === run.runId;
    const isSelected = idx === selectedIndex;

    return (
      <div
        key={`run-${run.runId}`}
        ref={(el) => {
          itemRefs.current[idx] = el;
        }}
        onClick={() => {
          setSelectedIndex(idx);
          api.setTrayActiveRun(run.runId);
        }}
        className={`relative px-3 py-2.5 cursor-pointer transition-colors ${
          isSelected
            ? selectedRowClass
            : colorPreset
            ? colorPreset.tintClass
            : "hover:bg-[var(--cp-bg-elevated)]/65"
        }`}
      >
        {isSelected && (
          <span className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full bg-[var(--cp-accent)]" />
        )}
        {!isSelected && colorPreset && (
          <span
            className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full ${colorPreset.barClass}`}
          />
        )}
        <div className={colorPreset || isSelected ? "pl-1.5" : ""}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              {colorPreset && (
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${colorPreset.dotClass}`}
                />
              )}
              <span className="text-xs font-medium truncate">{run.name}</span>
              {badgeText && (
                <span className="px-1 py-0 rounded text-[9px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                  {badgeText}
                </span>
              )}
              {isTrayActive && (
                <span className="px-1 py-0 rounded text-[9px] font-medium bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)] shrink-0">
                  状态栏
                </span>
              )}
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

            <div
              className="flex items-center gap-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => api.showMainWindow(run.runId)}
                title="在主窗口控制台查看 (Shift+Enter)"
                className="p-1 rounded-md hover:bg-[var(--cp-bg-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] transition-colors"
              >
                <Terminal className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => api.stopCommand(run.runId)}
                title="停止 (Enter)"
                className="p-1 rounded-md hover:bg-rose-500/15 text-rose-500 transition-colors"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <div
              className="flex items-center gap-1 flex-wrap"
              onClick={(e) => e.stopPropagation()}
            >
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
  };

  const renderGroupRow = (group: ScriptAbGroup, idx: number) => {
    const isRunning = group.state === "running";
    const isStopping = group.state === "stopping";
    const startText = group.startLabel?.trim() || "运行";
    const stopText = group.stopLabel?.trim() || "停止";
    const isSelected = idx === selectedIndex;
    const boundShortcut = trayConfig.scriptShortcuts.find(
      (s) => s.targetType === "ab_group" && s.targetId === group.id
    )?.shortcut;

    return (
      <div
        key={`grp-${group.id}`}
        ref={(el) => {
          itemRefs.current[idx] = el;
        }}
        onMouseEnter={() => setSelectedIndex(idx)}
        className={`relative px-3 py-2 transition-colors flex items-center justify-between gap-2 ${
          isSelected
            ? selectedRowClass
            : "hover:bg-[var(--cp-bg-elevated)]/65"
        }`}
      >
        {isSelected && (
          <span className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full bg-[var(--cp-accent)]" />
        )}
        <div className={`min-w-0 flex-1 ${isSelected ? "pl-1.5" : ""}`}>
          <div className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isRunning
                  ? "bg-emerald-500 animate-pulse"
                  : isStopping
                  ? "bg-amber-500 animate-pulse"
                  : "bg-[var(--cp-text-faint)]"
              }`}
            />
            <Layers className="w-3 h-3 text-[var(--cp-accent-text)] shrink-0" />
            <span className="text-xs font-medium truncate">{group.name}</span>
            <span className="px-1 py-0 rounded text-[9px] font-medium bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)] shrink-0">
              AB
            </span>
            {boundShortcut && (
              <span className="px-1 py-0 rounded text-[9px] font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-muted)] shrink-0">
                {formatShortcutDisplay(boundShortcut)}
              </span>
            )}
          </div>
          <div className="text-[10px] font-mono text-[var(--cp-text-muted)] truncate pl-4 mt-0.5">
            {isRunning && group.stopCommand
              ? `${stopText}: ${group.stopCommand}`
              : `${startText}: ${group.startCommand}`}
          </div>
        </div>

        <button
          disabled={isStopping}
          onClick={() => api.toggleAbGroup(group.id)}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 flex items-center gap-1 transition-colors disabled:opacity-60 ${
            isRunning
              ? "bg-rose-500 hover:bg-rose-600 text-white"
              : isStopping
              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
              : "bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white"
          }`}
        >
          {isStopping ? (
            <>
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
              停止中
            </>
          ) : isRunning ? (
            <>
              <Square className="w-2.5 h-2.5 fill-current" />
              {stopText}
            </>
          ) : (
            <>
              <Play className="w-2.5 h-2.5 fill-current" />
              {startText}
            </>
          )}
        </button>
      </div>
    );
  };

  const renderCommandRow = (
    item: {
      key: string;
      label: string;
      sub: string;
      payload: StartCommandPayload;
      isProject: boolean;
      color?: string | null;
    },
    idx: number
  ) => {
    const colorPreset = getCommandColor(item.color);
    const isSelected = idx === selectedIndex;
    const boundShortcut = trayConfig.scriptShortcuts.find(
      (s) =>
        s.targetType === item.payload.sourceType &&
        s.targetId === item.payload.sourceId
    )?.shortcut;

    return (
      <div
        key={item.key}
        ref={(el) => {
          itemRefs.current[idx] = el;
        }}
        onMouseEnter={() => setSelectedIndex(idx)}
        className={`relative px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
          isSelected
            ? selectedRowClass
            : colorPreset
            ? colorPreset.tintClass
            : "hover:bg-[var(--cp-bg-elevated)]/65"
        }`}
      >
        {isSelected && (
          <span className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full bg-[var(--cp-accent)]" />
        )}
        {!isSelected && colorPreset && (
          <span
            className={`absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full ${colorPreset.barClass}`}
          />
        )}
        <div className={`min-w-0 ${colorPreset || isSelected ? "pl-1.5" : ""}`}>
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
            {boundShortcut && (
              <span className="px-1 py-0 rounded text-[9px] font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-muted)] shrink-0">
                {formatShortcutDisplay(boundShortcut)}
              </span>
            )}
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
            setQuery("");
            setTab("running");
            setSelectedIndex(0);
          }}
          className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white shrink-0 flex items-center gap-1 transition-colors"
        >
          <Play className="w-2.5 h-2.5 fill-current" />
          运行
        </button>
      </div>
    );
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

      {/* 全局模糊搜索框（弹出即聚焦，可配置显隐） */}
      {trayConfig.showSearch && (
        <div className="px-2.5 py-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-surface)] shrink-0 space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cp-text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder="模糊搜索指令/脚本，或输入 :3000 杀端口..."
              className="w-full pl-8 pr-7 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none focus:border-[var(--cp-accent)]"
            />
            {query && (
              <button
                onClick={() => {
                  setQuery("");
                  setSelectedIndex(0);
                  focusSearchInput();
                }}
                title="清空搜索"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {portNotice && (
            <div className="px-2 py-1 rounded text-[11px] bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-secondary)] truncate">
              {portNotice}
            </div>
          )}
        </div>
      )}

      {/* 切换条（非搜索状态展示） */}
      {!isSearching && (
        <div className="h-9 px-2.5 flex items-center justify-between border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-surface)] shrink-0">
          <div className="flex items-center gap-1 text-[11px]">
            {trayConfig.showQuickLaunch && (
              <button
                onClick={() => {
                  setTab("launch");
                  setSelectedIndex(0);
                }}
                className={`px-2 py-1 rounded-md font-medium tabular-nums flex items-center gap-1 transition-colors ${
                  tab === "launch"
                    ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)]"
                    : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
                }`}
              >
                <Play className="w-3 h-3" />
                启动 ({launchItems.length})
              </button>
            )}
            <button
              onClick={() => {
                setTab("running");
                setSelectedIndex(0);
              }}
              className={`px-2 py-1 rounded-md font-medium tabular-nums flex items-center gap-1 transition-colors ${
                tab === "running"
                  ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)]"
                  : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
              }`}
            >
              <Activity className="w-3 h-3" />
              运行中 ({runningRuns.length})
            </button>
          </div>

          {snapshot.totalPorts > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--cp-accent-text)]">
              {snapshot.totalPorts} 端口
            </span>
          )}
        </div>
      )}

      {/* 列表内容区 */}
      <div className="flex-1 overflow-y-auto">
        {isSearching ? (
          searchResults.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <Search className="w-6 h-6 text-[var(--cp-text-faint)] mb-2" />
              <div className="text-xs font-medium text-[var(--cp-text-secondary)]">
                未找到匹配 “{query}” 的脚本或指令
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--cp-border-subtle)]">
              {searchResults.map((item, idx) => {
                if (item.kind === "kill_port") {
                  const isSelected = idx === selectedIndex;
                  return (
                    <div
                      key={item.key}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        api
                          .killPort(item.port)
                          .then((pids) => {
                            setPortNotice(`已释放 :${item.port} (PID: ${pids.join(", ")})`);
                            setTimeout(() => setPortNotice(null), 3500);
                            setQuery("");
                            setSelectedIndex(0);
                          })
                          .catch((err) => {
                            setPortNotice(err instanceof Error ? err.message : String(err));
                            setTimeout(() => setPortNotice(null), 3500);
                          });
                      }}
                      className={`relative px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-rose-500/15 ring-1 ring-inset ring-rose-500/60"
                          : "hover:bg-[var(--cp-bg-elevated)]/65"
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full bg-rose-500" />
                      )}
                      <div className="min-w-0 flex items-center gap-2 pl-1">
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          杀死占用端口 :{item.port} 的进程
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                        释放端口
                      </span>
                    </div>
                  );
                }
                if (item.kind === "running") {
                  return renderRunningRow(item.run, idx, "运行中");
                }
                if (item.kind === "ab_group") {
                  return renderGroupRow(item.group, idx);
                }
                return renderCommandRow(item, idx);
              })}
            </div>
          )
        ) : tab === "running" ? (
          runningRuns.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-9 h-9 rounded-lg bg-[var(--cp-bg-surface)] border border-[var(--cp-border-subtle)] flex items-center justify-center mb-2">
                <Terminal className="w-4 h-4 text-[var(--cp-text-muted)]" />
              </div>
              <div className="text-xs font-medium text-[var(--cp-text-secondary)]">
                暂无运行中的指令
              </div>
              {trayConfig.showQuickLaunch && (
                <button
                  onClick={() => setTab("launch")}
                  className="mt-2 text-[11px] text-[var(--cp-accent-text)] hover:underline"
                >
                  去快捷启动 →
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--cp-border-subtle)]">
              {runningRuns.map((run, idx) => renderRunningRow(run, idx))}
            </div>
          )
        ) : launchItems.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--cp-text-muted)]">
            没有可启动的指令
          </div>
        ) : (
          <div className="divide-y divide-[var(--cp-border-subtle)]">
            {launchItems.map((item, idx) =>
              item.kind === "ab_group"
                ? renderGroupRow(item.group, idx)
                : renderCommandRow(item, idx)
            )}
          </div>
        )}
      </div>

      {/* 键盘操作提示 */}
      <div className="px-3 py-1 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-bg-surface)] text-[10px] text-[var(--cp-text-faint)] flex items-center justify-between shrink-0">
        <span>
          ↑↓ 选择 · Enter 执行 · {formatShortcutDisplay(trayConfig.inAppCycleKey || "Tab")} 轮换
        </span>
        <span>{isSearching ? "Esc 清空" : "Esc 关闭"}</span>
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
