import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  HardDrive,
  Network,
  Play,
  RotateCw,
  Search,
  Square,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type { DashboardSnapshot, PortInfo, RunInstanceInfo } from "../types";
import { formatCpu, formatDuration, formatMemory, shortenPath } from "../lib/format";
import { api } from "../lib/tauri";
import { Sparkline } from "./Sparkline";

interface DashboardViewProps {
  snapshot: DashboardSnapshot;
  cpuHistory: Record<string, number[]>;
  memHistory: Record<string, number[]>;
  globalCpuHistory: number[];
  globalMemHistory: number[];
  onOpenConsole: (runId: string) => void;
  onStopRun: (runId: string) => void;
  onStopAll: () => void;
  onRestartRun: (run: RunInstanceInfo) => void;
  onRemoveRun: (runId: string) => void;
  onClearFinished: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  snapshot,
  cpuHistory,
  memHistory,
  globalCpuHistory,
  globalMemHistory,
  onOpenConsole,
  onStopRun,
  onStopAll,
  onRestartRun,
  onRemoveRun,
  onClearFinished,
}) => {
  const [filterMode, setFilterMode] = useState<"all" | "running">("all");
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [copiedPort, setCopiedPort] = useState<string | null>(null);
  const [portInput, setPortInput] = useState("");
  const [killingPort, setKillingPort] = useState(false);
  const [portFeedback, setPortFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    if (snapshot.runningCount === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [snapshot.runningCount]);

  const allActivePorts = useMemo(() => {
    const map = new Map<number, PortInfo>();
    for (const run of snapshot.runs) {
      if (run.status === "running") {
        for (const p of run.ports) {
          if (!map.has(p.port)) map.set(p.port, p);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.port - b.port);
  }, [snapshot.runs]);

  const totalProcessCount = useMemo(
    () =>
      snapshot.runs
        .filter((r) => r.status === "running")
        .reduce((acc, r) => acc + r.processCount, 0),
    [snapshot.runs]
  );

  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.runs.filter((r) => {
      if (filterMode === "running" && r.status !== "running") return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.commandLine.toLowerCase().includes(q) ||
        (r.projectName ?? "").toLowerCase().includes(q) ||
        r.ports.some((p) => String(p.port).includes(q))
      );
    });
  }, [snapshot.runs, filterMode, query]);

  const handleOpenPort = async (port: PortInfo) => {
    const host = port.host === "::1" ? "[::1]" : port.host || "localhost";
    try {
      await api.openExternalUrl(`http://${host}:${port.port}`);
    } catch {
      // ignore
    }
  };

  const handleCopyPort = async (port: number) => {
    try {
      await navigator.clipboard.writeText(`http://localhost:${port}`);
      setCopiedPort(String(port));
      setTimeout(() => setCopiedPort(null), 1200);
    } catch {
      // ignore
    }
  };

  const handleKillPort = async (portNum?: number) => {
    const raw = portNum ?? Number(portInput.trim());
    if (!Number.isInteger(raw) || raw < 1 || raw > 65535) {
      setPortFeedback({ ok: false, text: "请输入有效端口号 (1-65535)" });
      setTimeout(() => setPortFeedback(null), 3500);
      return;
    }
    setKillingPort(true);
    try {
      const pids = await api.killPort(raw);
      if (!portNum) setPortInput("");
      setPortFeedback({
        ok: true,
        text: `已释放端口 :${raw}（终止 PID: ${pids.join(", ")}）`,
      });
      setTimeout(() => setPortFeedback(null), 4000);
    } catch (err) {
      setPortFeedback({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
      setTimeout(() => setPortFeedback(null), 4500);
    } finally {
      setKillingPort(false);
    }
  };

  const statusBadge = (run: RunInstanceInfo) => {
    switch (run.status) {
      case "running":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 whitespace-nowrap shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            运行中
          </span>
        );
      case "stopped":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--cp-bg-subtle)] text-[var(--cp-text-muted)] border border-[var(--cp-border-subtle)] whitespace-nowrap shrink-0">
            已停止
          </span>
        );
      case "exited":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)] tabular-nums whitespace-nowrap shrink-0">
            完成({run.exitCode ?? 0})
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25 tabular-nums whitespace-nowrap shrink-0">
            异常({run.exitCode ?? -1})
          </span>
        );
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* 单行紧凑顶栏 */}
      <div className="min-h-11 px-4 py-1.5 border-b border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)]/90 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <h1 className="text-[13px] font-semibold text-[var(--cp-text-primary)] tracking-tight whitespace-nowrap">
            运行看板
          </h1>
          <span className="text-[11px] text-[var(--cp-text-muted)] hidden sm:inline whitespace-nowrap">
            进程 · 端口 · 资源实时监控
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 shrink-0">
            <input
              type="text"
              inputMode="numeric"
              value={portInput}
              onChange={(e) => setPortInput(e.target.value.replace(/[^\d]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleKillPort();
                }
              }}
              placeholder="端口号"
              className="px-2 py-1 w-20 rounded-md text-xs font-mono bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-default)] focus:border-rose-500 text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none transition-colors"
            />
            <button
              type="button"
              disabled={killingPort || !portInput.trim()}
              onClick={() => handleKillPort()}
              title="杀死占用指定端口的进程"
              className="px-2 py-1 rounded-md text-[11px] font-medium text-rose-600 dark:text-rose-400 bg-rose-500/8 border border-rose-500/25 hover:bg-rose-500/15 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              {killingPort ? "释放中..." : "杀端口"}
            </button>
          </div>

          <div className="relative">
            <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cp-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="筛选指令或端口..."
              className="pl-7 pr-2.5 py-1 w-40 rounded-md text-xs bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-default)] focus:border-[var(--cp-accent)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none transition-colors"
            />
          </div>

          <div className="inline-flex rounded-md bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-subtle)] p-0.5 text-[11px] shrink-0">
            <button
              onClick={() => setFilterMode("all")}
              className={`px-2.5 py-0.5 rounded-[5px] font-medium tabular-nums transition-colors whitespace-nowrap ${
                filterMode === "all"
                  ? "bg-[var(--cp-bg-surface)] text-[var(--cp-text-primary)] shadow-xs"
                  : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
              }`}
            >
              全部 {snapshot.runs.length}
            </button>
            <button
              onClick={() => setFilterMode("running")}
              className={`px-2.5 py-0.5 rounded-[5px] font-medium tabular-nums transition-colors whitespace-nowrap ${
                filterMode === "running"
                  ? "bg-[var(--cp-bg-surface)] text-[var(--cp-text-primary)] shadow-xs"
                  : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
              }`}
            >
              运行 {snapshot.runningCount}
            </button>
          </div>

          {snapshot.runs.some((r) => r.status !== "running") && (
            <button
              onClick={onClearFinished}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[var(--cp-text-secondary)] bg-[var(--cp-bg-surface)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-default)] transition-colors whitespace-nowrap shrink-0"
            >
              清理已结束
            </button>
          )}

          {snapshot.runningCount > 0 && (
            <button
              onClick={onStopAll}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium text-rose-600 dark:text-rose-400 bg-rose-500/8 border border-rose-500/25 hover:bg-rose-500/15 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <XCircle className="w-3 h-3 shrink-0" />
              全停
            </button>
          )}
        </div>
      </div>

      {/* 主体内容 */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {portFeedback && (
          <div
            className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              portFeedback.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300"
            }`}
          >
            <span>{portFeedback.text}</span>
            <button
              onClick={() => setPortFeedback(null)}
              className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {/* 4张高密度汇总条 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="cp-card px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--cp-text-muted)] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-500" />
                运行中
              </div>
              <div className="text-lg font-semibold font-mono tabular-nums text-[var(--cp-text-primary)] leading-tight mt-1">
                {snapshot.runningCount}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-subtle)] text-[11px] text-[var(--cp-text-muted)] font-mono tabular-nums whitespace-nowrap shrink-0">
              {totalProcessCount} 进程
            </span>
          </div>

          <div className="cp-card px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2">
            <div className="shrink-0">
              <div className="text-[11px] font-medium text-[var(--cp-text-muted)] flex items-center gap-1.5">
                <Network className="w-3.5 h-3.5 text-[var(--cp-accent)]" />
                监听端口
              </div>
              <div className="text-lg font-semibold font-mono tabular-nums text-[var(--cp-text-primary)] leading-tight mt-1">
                {snapshot.totalPorts}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-1 max-h-11 overflow-hidden">
              {allActivePorts.slice(0, 4).map((p) => (
                <button
                  key={p.port}
                  onClick={() => handleOpenPort(p)}
                  title={`打开 http://${p.host}:${p.port}`}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium tabular-nums bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)] hover:bg-[var(--cp-accent-soft-hover)] transition-colors whitespace-nowrap shrink-0"
                >
                  :{p.port}
                </button>
              ))}
            </div>
          </div>

          <div className="cp-card px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--cp-text-muted)] flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-amber-500" />
                合计 CPU
              </div>
              <div className="text-lg font-semibold font-mono tabular-nums text-[var(--cp-text-primary)] leading-tight mt-1">
                {formatCpu(snapshot.totalCpu)}
              </div>
            </div>
            <Sparkline data={globalCpuHistory} color="#f59e0b" width={64} height={24} />
          </div>

          <div className="cp-card px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--cp-text-muted)] flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-cyan-500" />
                合计内存
              </div>
              <div className="text-lg font-semibold font-mono tabular-nums text-[var(--cp-text-primary)] leading-tight mt-1">
                {formatMemory(snapshot.totalMemoryMb)}
              </div>
            </div>
            <Sparkline data={globalMemHistory} color="#06b6d4" width={64} height={24} />
          </div>
        </div>

        {/* 高密度紧凑列表 */}
        {filteredRuns.length === 0 ? (
          <div className="py-12 rounded-lg border border-dashed border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)]/50 flex flex-col items-center justify-center text-center px-4">
            <div className="w-9 h-9 rounded-lg bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-subtle)] flex items-center justify-center mb-2.5">
              <Terminal className="w-4 h-4 text-[var(--cp-text-muted)]" />
            </div>
            <div className="text-xs font-semibold text-[var(--cp-text-primary)]">
              {snapshot.runs.length === 0 ? "当前暂无执行记录" : "没有匹配的指令"}
            </div>
            <p className="text-[11px] text-[var(--cp-text-muted)] mt-1 max-w-md">
              从左侧项目 scripts 或自定义指令启动命令后，将在此统一展示端口与资源占用
            </p>
          </div>
        ) : (
          <div className="cp-card rounded-lg divide-y divide-[var(--cp-border-subtle)] overflow-hidden">
            {filteredRuns.map((run) => {
              const isRunning = run.status === "running";
              const rCpuHist = cpuHistory[run.runId] ?? [];
              const rMemHist = memHistory[run.runId] ?? [];

              return (
                <div
                  key={run.runId}
                  className="px-3.5 py-2.5 hover:bg-[var(--cp-bg-elevated)]/65 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* 左侧状态与名称 */}
                    <div className="flex items-center gap-2 min-w-[160px] flex-1 overflow-hidden">
                      {statusBadge(run)}
                      <span className="text-xs font-semibold text-[var(--cp-text-primary)] truncate">
                        {run.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--cp-bg-subtle)] text-[var(--cp-text-muted)] whitespace-nowrap shrink-0">
                        {run.projectName || "自定义"}
                      </span>
                      {run.pid && isRunning && (
                        <span className="text-[10px] font-mono tabular-nums text-[var(--cp-text-muted)] whitespace-nowrap shrink-0">
                          PID {run.pid}
                          {run.processCount > 1 ? `(+${run.processCount - 1})` : ""}
                        </span>
                      )}
                      <span className="text-[10px] font-mono tabular-nums text-[var(--cp-text-faint)] whitespace-nowrap shrink-0">
                        · {formatDuration(run.startedAt, run.endedAt, now)}
                      </span>
                    </div>

                    {/* 右侧端口、资源与操作 */}
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0 max-w-full">
                      {/* 端口 */}
                      <div className="flex flex-wrap items-center gap-1">
                        {run.ports.map((p) => (
                          <div
                            key={p.port}
                            className="inline-flex items-center rounded bg-[var(--cp-accent-soft)] border border-[var(--cp-accent-border)] overflow-hidden shrink-0"
                          >
                            <button
                              onClick={() => handleOpenPort(p)}
                              title={`打开 http://${p.host}:${p.port}`}
                              className="px-1.5 py-0.5 text-[11px] font-mono font-medium tabular-nums text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft-hover)] flex items-center gap-0.5 transition-colors whitespace-nowrap"
                            >
                              :{p.port}
                              <ExternalLink className="w-2.5 h-2.5 opacity-75 shrink-0" />
                            </button>
                            <button
                              onClick={() => handleCopyPort(p.port)}
                              title="复制地址"
                              className="px-1 py-0.5 text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft-hover)] border-l border-[var(--cp-accent-border)] transition-colors shrink-0"
                            >
                              {copiedPort === String(p.port) ? (
                                <Check className="w-2.5 h-2.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-2.5 h-2.5" />
                              )}
                            </button>
                            <button
                              onClick={() => handleKillPort(p.port)}
                              title={`杀死占用端口 :${p.port} 的进程`}
                              className="px-1 py-0.5 text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/12 border-l border-[var(--cp-accent-border)] transition-colors shrink-0"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* CPU + 内存 */}
                      <div className="hidden md:flex items-center gap-3 text-[11px] font-mono tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[var(--cp-text-secondary)] w-11 text-right whitespace-nowrap">
                            {formatCpu(run.cpuUsage)}
                          </span>
                          {isRunning && (
                            <Sparkline data={rCpuHist} color="#f59e0b" width={40} height={14} />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[var(--cp-text-secondary)] w-14 text-right whitespace-nowrap">
                            {formatMemory(run.memoryMb)}
                          </span>
                          {isRunning && (
                            <Sparkline data={rMemHist} color="#06b6d4" width={40} height={14} />
                          )}
                        </div>
                      </div>

                      {/* 操作按钮 */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => onOpenConsole(run.runId)}
                          className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-subtle)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Terminal className="w-3 h-3 shrink-0" />
                          日志
                        </button>

                        {isRunning ? (
                          <>
                            <button
                              onClick={() => onRestartRun(run)}
                              title="重启"
                              className="p-1.5 rounded-md border border-[var(--cp-border-default)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors shrink-0"
                            >
                              <RotateCw className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => onStopRun(run.runId)}
                              title="停止进程树"
                              className="px-2 py-1 rounded-md text-[11px] font-medium bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                              停止
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => onRestartRun(run)}
                              title="再次执行"
                              className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-accent-soft)] hover:bg-[var(--cp-accent-soft-hover)] border border-[var(--cp-accent-border)] text-[var(--cp-accent-text)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                              重跑
                            </button>
                            <button
                              onClick={() => onRemoveRun(run.runId)}
                              title="移除记录"
                              className="p-1.5 rounded-md text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 第二行：命令与路径极简展示 */}
                  <div className="mt-1.5 flex items-center justify-between gap-4 text-[11px] font-mono text-[var(--cp-text-muted)]">
                    <span className="truncate min-w-0">
                      <span className="text-[var(--cp-text-faint)] select-none">$ </span>
                      {run.commandLine}
                    </span>
                    <span className="truncate shrink-0 max-w-[180px] hidden sm:inline text-[var(--cp-text-faint)]">
                      {shortenPath(run.cwd)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
