import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eraser,
  Maximize2,
  Minimize2,
  RotateCw,
  Search,
  Send,
  Square,
  Terminal,
  X,
} from "lucide-react";
import type { CommandConfig, LogLine, RunInstanceInfo } from "../types";
import { parseAnsiLine, stripAnsi } from "../lib/ansi";
import { formatTime, shortenPath } from "../lib/format";

interface ConsoleDockProps {
  openTabs: string[];
  activeRunId: string | null;
  runsById: Record<string, RunInstanceInfo>;
  logsByRun: Record<string, LogLine[]>;
  isOpen: boolean;
  theme: "light" | "dark";
  onToggleOpen: () => void;
  onSelectTab: (runId: string) => void;
  onCloseTab: (runId: string) => void;
  onClearLogs: (runId: string) => void;
  onStopRun: (runId: string) => void;
  onRestartRun: (run: RunInstanceInfo) => void;
  onSendStdin: (runId: string, input: string) => Promise<void>;
  onQuickSaveCommand: (cmd: CommandConfig) => Promise<void>;
}

export const ConsoleDock: React.FC<ConsoleDockProps> = ({
  openTabs,
  activeRunId,
  runsById,
  logsByRun,
  isOpen,
  theme,
  onToggleOpen,
  onSelectTab,
  onCloseTab,
  onClearLogs,
  onStopRun,
  onRestartRun,
  onSendStdin,
  onQuickSaveCommand,
}) => {
  const [height, setHeight] = useState(220);
  const [maximized, setMaximized] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [search, setSearch] = useState("");
  const [onlyStderr, setOnlyStderr] = useState(false);
  const [stdinText, setStdinText] = useState("");
  const [lastInputByRun, setLastInputByRun] = useState<Record<string, string>>({});
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [copied, setCopied] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startYRef = useRef(0);
  const startHRef = useRef(220);

  const activeRun = activeRunId ? runsById[activeRunId] : undefined;
  const rawLogs = activeRunId ? logsByRun[activeRunId] ?? [] : [];

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawLogs.filter((l) => {
      if (onlyStderr && l.stream !== "stderr") return false;
      if (!q) return true;
      return stripAnsi(l.content).toLowerCase().includes(q);
    });
  }, [rawLogs, search, onlyStderr]);

  useEffect(() => {
    if (!autoScroll || !isOpen) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [filteredLogs.length, activeRunId, autoScroll, isOpen]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const delta = startYRef.current - e.clientY;
      const next = Math.max(180, Math.min(window.innerHeight * 0.78, startHRef.current + delta));
      setHeight(next);
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  if (openTabs.length === 0) return null;

  const handleCopyAll = async () => {
    const text = filteredLogs.map((l) => stripAnsi(l.content)).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRunId || activeRun?.status !== "running" || !stdinText.trim()) return;
    const val = stdinText.trim();
    setLastInputByRun((prev) => ({ ...prev, [activeRunId]: val }));
    setStdinText("");
    await onSendStdin(activeRunId, val);
  };

  const commandToSave =
    stdinText.trim() || (activeRunId ? lastInputByRun[activeRunId] ?? "" : "");

  const handleQuickSave = async () => {
    if (!activeRun || !commandToSave) return;
    const spaceIdx = commandToSave.indexOf(" ");
    const command = spaceIdx === -1 ? commandToSave : commandToSave.slice(0, spaceIdx);
    const args = spaceIdx === -1 ? "" : commandToSave.slice(spaceIdx + 1).trim();
    const shortName =
      commandToSave.length > 36 ? `${commandToSave.slice(0, 36)}...` : commandToSave;
    const now = Date.now();
    try {
      await onQuickSaveCommand({
        id: "",
        name: shortName,
        description: `从控制台保存 (${shortenPath(activeRun.cwd)})`,
        command,
        args,
        cwd: activeRun.cwd,
        useShell: true,
        env: activeRun.env ?? [],
        projectId: activeRun.projectId ?? null,
        createdAt: now,
        updatedAt: now,
      });
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 1500);
    } catch {
      // 错误已在 App 层统一提示
    }
  };

  const statusDot = (run?: RunInstanceInfo) => {
    if (!run) return "bg-slate-400 dark:bg-slate-500";
    if (run.status === "running") return "bg-emerald-500 dark:bg-emerald-400 animate-pulse";
    if (run.status === "failed") return "bg-rose-500 dark:bg-rose-400";
    if (run.status === "exited") return "bg-[var(--cp-accent)]";
    return "bg-slate-400";
  };

  const dockHeight = !isOpen ? 34 : maximized ? "72vh" : `${height}px`;

  return (
    <div
      style={{ height: dockHeight }}
      className="shrink-0 flex flex-col bg-[var(--cp-bg-terminal)] text-[var(--cp-text-primary)] border-t border-[var(--cp-border-default)] transition-[height] duration-75"
    >
      {/* 拖拽调高条 */}
      {isOpen && !maximized && (
        <div
          onMouseDown={(e) => {
            draggingRef.current = true;
            startYRef.current = e.clientY;
            startHRef.current = height;
          }}
          className="h-1 cursor-ns-resize hover:bg-[var(--cp-accent)]/60 transition-colors"
        />
      )}

      {/* Tab 栏 + 控制台工具条 */}
      <div className="h-[34px] px-2.5 flex items-center justify-between border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-terminal-bar)] select-none gap-2 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          <div className="px-2 flex items-center gap-1.5 text-[11px] font-medium text-[var(--cp-text-muted)] whitespace-nowrap shrink-0">
            <Terminal className="w-3.5 h-3.5 text-[var(--cp-accent-text)] shrink-0" />
            <span>控制台</span>
          </div>

          {openTabs.map((tabId) => {
            const run = runsById[tabId];
            const active = tabId === activeRunId;
            return (
              <div
                key={tabId}
                onClick={() => {
                  onSelectTab(tabId);
                  if (!isOpen) onToggleOpen();
                }}
                className={`group relative flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs cursor-pointer shrink-0 max-w-[180px] transition-colors ${
                  active
                    ? "bg-[var(--cp-bg-terminal)] text-[var(--cp-text-primary)] border border-[var(--cp-border-default)] shadow-2xs"
                    : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]/70"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(run)}`} />
                <span className="truncate">{run?.name ?? "已移除"}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tabId);
                  }}
                  className="opacity-50 group-hover:opacity-100 hover:text-rose-500 ml-0.5 transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* 右侧工具按钮 */}
        <div className="flex items-center gap-1 shrink-0">
          {isOpen && activeRun && (
            <>
              <div className="relative hidden sm:block">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="过滤日志..."
                  className="pl-6 pr-2 py-0.5 w-32 rounded-md text-[11px] bg-[var(--cp-bg-terminal)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none focus:border-[var(--cp-accent)]"
                />
              </div>

              <button
                onClick={() => setOnlyStderr((v) => !v)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  onlyStderr
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30"
                    : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
                }`}
              >
                仅错误
              </button>

              <button
                onClick={() => setAutoScroll((v) => !v)}
                title="自动滚动到底部"
                className={`p-1 rounded-md transition-colors ${
                  autoScroll
                    ? "text-[var(--cp-accent-text)] bg-[var(--cp-accent-soft)]"
                    : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
                }`}
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleCopyAll}
                title="复制日志"
                className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              <button
                onClick={() => onClearLogs(activeRun.runId)}
                title="清空日志"
                className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>

              {activeRun.status === "running" ? (
                <button
                  onClick={() => onStopRun(activeRun.runId)}
                  title="停止进程"
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/20 text-rose-600 dark:text-rose-300 flex items-center gap-1 ml-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                  停止
                </button>
              ) : (
                <button
                  onClick={() => onRestartRun(activeRun)}
                  title="重新运行"
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--cp-accent-soft)] hover:bg-[var(--cp-accent-soft-hover)] border border-[var(--cp-accent-border)] text-[var(--cp-accent-text)] flex items-center gap-1 ml-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCw className="w-2.5 h-2.5 shrink-0" />
                  重跑
                </button>
              )}

              <button
                onClick={() => setMaximized((v) => !v)}
                title={maximized ? "还原" : "最大化"}
                className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
              >
                {maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </>
          )}

          <button
            onClick={onToggleOpen}
            title={isOpen ? "收起控制台" : "展开控制台"}
            className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 日志输出区 */}
      {isOpen && (
        <>
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto terminal-scroll px-3 py-2 font-mono text-[11px] leading-[18px] space-y-0.5"
          >
            {filteredLogs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[var(--cp-text-faint)] text-xs">
                等待进程输出...
              </div>
            ) : (
              filteredLogs.map((line) => {
                const segments = parseAnsiLine(line.content, theme);
                const isSys = line.stream === "system";
                const isErr = line.stream === "stderr";
                return (
                  <div
                    key={line.id}
                    className={`flex items-start gap-2.5 hover:bg-[var(--cp-bg-subtle)]/50 px-1.5 py-0.5 rounded transition-colors ${
                      isSys
                        ? "text-[var(--cp-accent-text)]"
                        : isErr
                        ? "text-rose-600 dark:text-rose-300/95"
                        : "text-[var(--cp-text-secondary)]"
                    }`}
                  >
                    <span className="text-[10px] text-[var(--cp-text-faint)] tabular-nums shrink-0 select-none pt-0.5">
                      {formatTime(line.timestamp)}
                    </span>
                    <span className="whitespace-pre-wrap break-all flex-1">
                      {segments.map((seg, idx) => (
                        <span
                          key={idx}
                          style={{
                            color: seg.color,
                            backgroundColor: seg.bgColor,
                            fontWeight: seg.bold ? 600 : undefined,
                            opacity: seg.dim ? 0.65 : undefined,
                            fontStyle: seg.italic ? "italic" : undefined,
                            textDecoration: seg.underline ? "underline" : undefined,
                          }}
                        >
                          {seg.text}
                        </span>
                      ))}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* stdin 输入与快速保存栏 */}
          {activeRun && (
            <form
              onSubmit={handleSend}
              className="px-3 py-1.5 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-bg-terminal-bar)] flex items-center gap-2 shrink-0"
            >
              <span className="text-xs font-mono text-[var(--cp-accent-text)] select-none shrink-0 font-semibold">
                &gt;
              </span>
              <input
                type="text"
                value={stdinText}
                onChange={(e) => setStdinText(e.target.value)}
                placeholder={
                  activeRun.status === "running"
                    ? "输入指令：Enter 发送到 stdin，或点击右侧保存为常用指令..."
                    : "输入指令并点击右侧保存为当前目录下的常用指令..."
                }
                className="flex-1 min-w-0 bg-transparent font-mono text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none"
              />
              <span
                title={activeRun.cwd}
                className="hidden md:inline-block max-w-[160px] truncate font-mono text-[10px] text-[var(--cp-text-muted)] shrink-0"
              >
                {shortenPath(activeRun.cwd)}
              </span>
              <button
                type="button"
                onClick={handleQuickSave}
                disabled={!commandToSave}
                title={
                  commandToSave
                    ? `保存 "${commandToSave}" 到目录 ${activeRun.cwd}`
                    : "请先输入指令再保存"
                }
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  savedFeedback
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : commandToSave
                    ? "text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] bg-[var(--cp-bg-surface)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-subtle)]"
                    : "text-[var(--cp-text-faint)] cursor-not-allowed"
                }`}
              >
                {savedFeedback ? (
                  <>
                    <Check className="w-3 h-3 shrink-0" />
                    已保存
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3 h-3 shrink-0" />
                    保存指令
                  </>
                )}
              </button>
              {activeRun.status === "running" && (
                <button
                  type="submit"
                  className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3 h-3 shrink-0" />
                  发送
                </button>
              )}
            </form>
          )}
        </>
      )}
    </div>
  );
};
