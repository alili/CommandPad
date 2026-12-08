import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  FolderOpen,
  Play,
  RefreshCw,
  Search,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import type { PackageManager, Project, RunInstanceInfo, StartCommandPayload } from "../types";
import { formatCpu, formatMemory, shortenPath } from "../lib/format";

interface ProjectViewProps {
  project: Project;
  runs: RunInstanceInfo[];
  onRefresh: (projectId: string) => void;
  onDelete: (projectId: string) => void;
  onChangePm: (projectId: string, pm: PackageManager) => void;
  onSaveDefaultArgs: (projectId: string, scriptName: string, defaultArgs: string) => void;
  onRunScript: (payload: StartCommandPayload) => void;
  onStopRun: (runId: string) => void;
  onOpenConsole: (runId: string) => void;
}

const PM_OPTIONS: PackageManager[] = ["pnpm", "npm", "yarn", "bun"];

export const ProjectView: React.FC<ProjectViewProps> = ({
  project,
  runs,
  onRefresh,
  onDelete,
  onChangePm,
  onSaveDefaultArgs,
  onRunScript,
  onStopRun,
  onOpenConsole,
}) => {
  const [query, setQuery] = useState("");
  const [copiedPath, setCopiedPath] = useState(false);
  const [argDrafts, setArgDrafts] = useState<Record<string, string>>({});

  const filteredScripts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return project.scripts;
    return project.scripts.filter(
      (s) => s.name.toLowerCase().includes(q) || s.script.toLowerCase().includes(q)
    );
  }, [project.scripts, query]);

  const getDraftArgs = (scriptName: string, fallback: string) =>
    argDrafts[scriptName] !== undefined ? argDrafts[scriptName] : fallback;

  const findRunningInstance = (scriptName: string) => {
    const sourceId = `${project.id}::${scriptName}`;
    return runs.find((r) => r.status === "running" && r.sourceId === sourceId);
  };

  const buildCommand = (scriptName: string) => {
    const pm = project.packageManager;
    if (pm === "yarn") return `yarn ${scriptName}`;
    if (pm === "pnpm") return `pnpm run ${scriptName}`;
    if (pm === "bun") return `bun run ${scriptName}`;
    return `npm run ${scriptName}`;
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(project.path);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* 单行紧凑项目工具栏 */}
      <div className="min-h-11 px-4 py-1.5 border-b border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)]/90 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-[13px] font-semibold text-[var(--cp-text-primary)] tracking-tight truncate whitespace-nowrap">
            {project.name}
          </h1>
          {project.version && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums bg-[var(--cp-bg-subtle)] text-[var(--cp-text-muted)] border border-[var(--cp-border-subtle)] whitespace-nowrap shrink-0">
              v{project.version}
            </span>
          )}
          <button
            onClick={handleCopyPath}
            title={project.path}
            className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-subtle)] text-[11px] text-[var(--cp-text-muted)] font-mono truncate max-w-xs transition-colors shrink-0"
          >
            <FolderOpen className="w-3 h-3 shrink-0" />
            <span className="truncate">{shortenPath(project.path)}</span>
            {copiedPath ? (
              <Check className="w-3 h-3 text-emerald-500 shrink-0" />
            ) : (
              <Copy className="w-3 h-3 opacity-70 shrink-0" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cp-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`筛选 (${project.scripts.length})...`}
              className="pl-7 pr-2.5 py-1 w-36 rounded-md text-xs bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-default)] focus:border-[var(--cp-accent)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none transition-colors"
            />
          </div>

          <select
            value={project.packageManager}
            onChange={(e) => onChangePm(project.id, e.target.value as PackageManager)}
            className="px-2 py-1 rounded-md bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-default)] text-xs font-mono font-medium text-[var(--cp-text-primary)] focus:border-[var(--cp-accent)] focus:outline-none whitespace-nowrap shrink-0"
          >
            {PM_OPTIONS.map((pm) => (
              <option key={pm} value={pm}>
                {pm}
              </option>
            ))}
          </select>

          <button
            onClick={() => onRefresh(project.id)}
            title="刷新 package.json"
            className="px-2.5 py-1 rounded-md border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3 h-3 shrink-0" />
            刷新
          </button>

          <button
            onClick={() => onDelete(project.id)}
            title="移除项目"
            className="p-1.5 rounded-md border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] text-[var(--cp-text-muted)] hover:text-rose-500 hover:border-rose-500/30 hover:bg-rose-500/10 transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 高密度 Scripts 列表 */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {filteredScripts.length === 0 ? (
          <div className="py-12 rounded-lg border border-dashed border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)]/50 text-center text-xs text-[var(--cp-text-muted)]">
            未在 package.json 中找到匹配的 scripts
          </div>
        ) : (
          <div className="cp-card rounded-lg divide-y divide-[var(--cp-border-subtle)] overflow-hidden">
            {filteredScripts.map((s) => {
              const running = findRunningInstance(s.name);
              const argsVal = getDraftArgs(s.name, s.defaultArgs);
              const cmdBase = buildCommand(s.name);

              return (
                <div
                  key={s.name}
                  className="px-3.5 py-2.5 hover:bg-[var(--cp-bg-elevated)]/65 flex flex-col gap-2 transition-colors"
                >
                  {/* 第一行：脚本名、命令内容与运行状态 */}
                  <div className="min-w-0 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)] whitespace-nowrap shrink-0">
                        {s.name}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--cp-text-secondary)] truncate min-w-0">
                        {s.script}
                      </span>
                    </div>
                    {running && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium tabular-nums bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 whitespace-nowrap shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {running.ports.length > 0
                          ? running.ports.map((p) => `:${p.port}`).join(",")
                          : "运行中"}
                        {` · ${formatCpu(running.cpuUsage)} / ${formatMemory(running.memoryMb)}`}
                      </span>
                    )}
                  </div>

                  {/* 第二行：参数输入 + 执行按钮 */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center rounded-md border border-[var(--cp-border-default)] bg-[var(--cp-bg-code)] focus-within:border-[var(--cp-accent)] overflow-hidden flex-1 min-w-0 max-w-md transition-colors">
                      <span className="px-2 py-1 text-[10px] font-mono font-medium text-[var(--cp-text-muted)] border-r border-[var(--cp-border-subtle)] bg-[var(--cp-bg-elevated)] select-none whitespace-nowrap shrink-0">
                        参数
                      </span>
                      <input
                        type="text"
                        value={argsVal}
                        onChange={(e) =>
                          setArgDrafts((prev) => ({ ...prev, [s.name]: e.target.value }))
                        }
                        onBlur={() => {
                          if (argsVal !== s.defaultArgs) {
                            onSaveDefaultArgs(project.id, s.name, argsVal);
                          }
                        }}
                        placeholder="--port 3001"
                        className="px-2.5 py-1 w-full min-w-0 text-[11px] font-mono bg-transparent text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {running ? (
                        <>
                          <button
                            onClick={() => onOpenConsole(running.runId)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-subtle)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Terminal className="w-3 h-3 shrink-0" />
                            日志
                          </button>
                          <button
                            onClick={() => onStopRun(running.runId)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                            停止
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => {
                            const finalArgs =
                              project.packageManager === "npm" && argsVal.trim()
                                ? `-- ${argsVal.trim()}`
                                : argsVal.trim();
                            onRunScript({
                              sourceType: "package_script",
                              sourceId: `${project.id}::${s.name}`,
                              projectId: project.id,
                              projectName: project.name,
                              name: `${project.name}:${s.name}`,
                              command: cmdBase,
                              args: finalArgs,
                              cwd: project.path,
                              useShell: true,
                              env: [],
                            });
                          }}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                          运行
                        </button>
                      )}
                    </div>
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
