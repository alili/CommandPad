import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CopyPlus,
  Edit3,
  FolderOpen,
  Layers,
  Loader2,
  Palette,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Tag,
  Terminal,
  Trash2,
} from "lucide-react";
import type {
  CommandConfig,
  RunInstanceInfo,
  ScriptAbGroup,
  StartCommandPayload,
} from "../types";
import { getCommandColor, getCommandColorPresets } from "../lib/commandColors";
import { shortenPath } from "../lib/format";
import { formatShortcutDisplay } from "./ShortcutRecorder";

interface CustomCommandsViewProps {
  commands: CommandConfig[];
  scriptGroups: ScriptAbGroup[];
  runs: RunInstanceInfo[];
  colorLabels?: Record<string, string>;
  onEditColorLabels: () => void;
  onNewCommand: () => void;
  onEditCommand: (cmd: CommandConfig) => void;
  onDuplicateCommand: (cmd: CommandConfig) => void;
  onDeleteCommand: (commandId: string) => void;
  onUpdateCommandColor: (cmd: CommandConfig, color: string | null) => void;
  onRunCommand: (payload: StartCommandPayload) => void;
  onRunWithArgs: (payload: StartCommandPayload) => void;
  onStopRun: (runId: string) => void;
  onOpenConsole: (runId: string) => void;
  onNewGroup: () => void;
  onEditGroup: (group: ScriptAbGroup) => void;
  onDeleteGroup: (groupId: string) => void;
  onToggleGroup: (groupId: string) => void;
}

export const CustomCommandsView: React.FC<CustomCommandsViewProps> = ({
  commands,
  scriptGroups,
  runs,
  colorLabels,
  onEditColorLabels,
  onNewCommand,
  onEditCommand,
  onDuplicateCommand,
  onDeleteCommand,
  onUpdateCommandColor,
  onRunCommand,
  onRunWithArgs,
  onStopRun,
  onOpenConsole,
  onNewGroup,
  onEditGroup,
  onDeleteGroup,
  onToggleGroup,
}) => {
  const [query, setQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<string | null>(null);
  const [colorPickerId, setColorPickerId] = useState<string | null>(null);
  const pickerContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!colorPickerId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(e.target as Node)
      ) {
        setColorPickerId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [colorPickerId]);

  const colorPresets = useMemo(
    () => getCommandColorPresets(colorLabels),
    [colorLabels]
  );

  const usedColorIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of commands) {
      if (c.color) set.add(c.color);
    }
    return set;
  }, [commands]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scriptGroups.filter((g) => {
      if (colorFilter && g.color !== colorFilter) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.startCommand.toLowerCase().includes(q) ||
        g.stopCommand.toLowerCase().includes(q)
      );
    });
  }, [scriptGroups, query, colorFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commands.filter((c) => {
      if (colorFilter && c.color !== colorFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [commands, query, colorFilter]);

  const toPayload = (cmd: CommandConfig): StartCommandPayload => ({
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
  });

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="min-h-11 px-4 py-1.5 border-b border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)]/90 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <h1 className="text-[13px] font-semibold text-[var(--cp-text-primary)] tracking-tight whitespace-nowrap">
            自定义指令
          </h1>
          <span className="text-[11px] text-[var(--cp-text-muted)] hidden sm:inline whitespace-nowrap">
            快捷执行操作与卡片颜色标签管理
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {usedColorIds.size > 0 && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-subtle)]">
              <button
                type="button"
                onClick={() => setColorFilter(null)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                  colorFilter === null
                    ? "bg-[var(--cp-bg-subtle)] text-[var(--cp-text-primary)]"
                    : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
                }`}
              >
                全部
              </button>
              {colorPresets
                .filter((p) => usedColorIds.has(p.id))
                .map((preset) => {
                  const active = colorFilter === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={`筛选：${preset.label}`}
                      onClick={() => setColorFilter(active ? null : preset.id)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? "bg-[var(--cp-bg-subtle)] text-[var(--cp-text-primary)] ring-1 ring-[var(--cp-border-strong)]"
                          : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${preset.dotClass}`} />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
            </div>
          )}

          <button
            type="button"
            onClick={onEditColorLabels}
            title="自定义颜色标签文字"
            className="px-2 py-1 rounded-md text-xs font-medium bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-default)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <Tag className="w-3 h-3 shrink-0" />
            标签文字
          </button>

          <div className="relative">
            <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cp-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索指令名称..."
              className="pl-7 pr-2.5 py-1 w-40 rounded-md text-xs bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-default)] focus:border-[var(--cp-accent)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none transition-colors"
            />
          </div>
          <button
            onClick={onNewGroup}
            title="新建 AB 启停指令"
            className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-accent-border)] text-[var(--cp-accent-text)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            新建 AB 指令
          </button>
          <button
            onClick={onNewCommand}
            className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            新建指令
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {filtered.length === 0 && filteredGroups.length === 0 ? (
          <div className="py-12 rounded-lg border border-dashed border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)]/50 flex flex-col items-center justify-center text-center px-4">
            <div className="w-9 h-9 rounded-lg bg-[var(--cp-accent-soft)] border border-[var(--cp-accent-border)] flex items-center justify-center mb-2.5">
              <Terminal className="w-4 h-4 text-[var(--cp-accent-text)]" />
            </div>
            <div className="text-xs font-semibold text-[var(--cp-text-primary)]">
              {commands.length === 0 && scriptGroups.length === 0
                ? "还没有自定义终端指令"
                : "没有匹配的指令"}
            </div>
            {commands.length === 0 && scriptGroups.length === 0 && (
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={onNewCommand}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  创建第一条指令
                </button>
                <button
                  onClick={onNewGroup}
                  className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--cp-accent-border)] bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] flex items-center gap-1 transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  创建 AB 启停指令
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredGroups.map((group) => {
              const isRunning = group.state === "running";
              const isStopping = group.state === "stopping";
              const startText = group.startLabel?.trim() || "运行";
              const stopText = group.stopLabel?.trim() || "停止";
              const runningInst = runs.find(
                (r) =>
                  r.status === "running" &&
                  (r.sourceType === "ab_group_start" || r.sourceType === "ab_group_stop") &&
                  r.sourceId === group.id
              );

              return (
                <div
                  key={`ab-${group.id}`}
                  className="cp-card relative p-3 rounded-lg flex flex-col justify-between gap-2.5 border border-[var(--cp-accent-border)]/70 bg-[var(--cp-bg-elevated)]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 pt-0.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isRunning
                              ? "bg-emerald-500 animate-pulse"
                              : isStopping
                              ? "bg-amber-500 animate-pulse"
                              : "bg-[var(--cp-text-faint)]"
                          }`}
                        />
                        <h3 className="text-xs font-semibold text-[var(--cp-text-primary)] truncate">
                          {group.name}
                        </h3>
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded border border-[var(--cp-accent-border)] bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] text-[10px] font-medium shrink-0">
                          <Layers className="w-2.5 h-2.5" />
                          AB
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={() => onEditGroup(group)}
                          title="编辑 AB 指令"
                          className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteGroup(group.id)}
                          title="删除 AB 指令"
                          className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {group.description && (
                      <p className="text-[11px] text-[var(--cp-text-muted)] line-clamp-1">
                        {group.description}
                      </p>
                    )}

                    <div className="space-y-1 text-[10px] font-mono bg-[var(--cp-bg-surface)] border border-[var(--cp-border-subtle)] rounded-md p-2">
                      <div className="flex items-center gap-1.5 truncate text-[var(--cp-text-secondary)]">
                        <span className="text-[var(--cp-accent-text)] font-semibold shrink-0">
                          A:
                        </span>
                        <span className="truncate">
                          {[group.startCommand, group.startArgs].filter(Boolean).join(" ")}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate text-[var(--cp-text-muted)]">
                        <span className="text-rose-500 font-semibold shrink-0">B:</span>
                        <span className="truncate">
                          {group.stopCommand
                            ? [group.stopCommand, group.stopArgs].filter(Boolean).join(" ")
                            : "直接终止启动进程"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--cp-border-subtle)]">
                    <div className="flex items-center gap-1.5 min-w-0 text-[10px] text-[var(--cp-text-muted)]">
                      <FolderOpen className="w-3 h-3 shrink-0" />
                      <span className="truncate font-mono" title={group.cwd}>
                        {shortenPath(group.cwd)}
                      </span>
                      {group.toggleShortcut && (
                        <span className="px-1 py-0 rounded bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] font-mono shrink-0">
                          {formatShortcutDisplay(group.toggleShortcut)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {runningInst && (
                        <button
                          onClick={() => onOpenConsole(runningInst.runId)}
                          title="查看控制台"
                          className="p-1 rounded-md border border-[var(--cp-border-default)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        disabled={isStopping}
                        onClick={() => onToggleGroup(group.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-60 ${
                          isRunning
                            ? "bg-rose-500 hover:bg-rose-600 text-white"
                            : isStopping
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                            : "bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white"
                        }`}
                      >
                        {isStopping ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            停止中...
                          </>
                        ) : isRunning ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            {stopText}
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            {startText}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {filtered.map((cmd) => {
              const running = runs.find(
                (r) => r.status === "running" && r.sourceId === cmd.id
              );
              const colorPreset = getCommandColor(cmd.color, colorLabels);
              const isPickerOpen = colorPickerId === cmd.id;

              return (
                <div
                  key={cmd.id}
                  className={`cp-card relative p-3 rounded-lg flex flex-col justify-between gap-3 transition-colors overflow-visible ${
                    colorPreset
                      ? `${colorPreset.cardBorderClass} ${colorPreset.tintClass}`
                      : "hover:border-[var(--cp-border-strong)]"
                  }`}
                >
                  {colorPreset && (
                    <span
                      className={`absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full ${colorPreset.barClass}`}
                    />
                  )}

                  <div className={`space-y-1 ${colorPreset ? "pl-1.5" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 pt-0.5">
                        {colorPreset && (
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${colorPreset.dotClass}`}
                          />
                        )}
                        <h3 className="text-xs font-semibold text-[var(--cp-text-primary)] truncate">
                          {cmd.name}
                        </h3>
                        {running && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium tabular-nums bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 whitespace-nowrap shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            运行中
                            {running.ports.length > 0 && ` :${running.ports[0].port}`}
                          </span>
                        )}
                      </div>

                      <div
                        className="relative flex items-center gap-0.5 shrink-0"
                        ref={isPickerOpen ? pickerContainerRef : undefined}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setColorPickerId(isPickerOpen ? null : cmd.id)
                          }
                          title="配置颜色标签"
                          className={`p-1 rounded-md transition-colors ${
                            isPickerOpen
                              ? "text-[var(--cp-accent-text)] bg-[var(--cp-accent-soft)]"
                              : "text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
                          }`}
                        >
                          <Palette className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCommand(cmd)}
                          title="编辑"
                          className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateCommand(cmd)}
                          title="复制配置"
                          className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCommand(cmd.id)}
                          title="删除"
                          className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        {isPickerOpen && (
                          <div
                            className="absolute right-0 top-7 z-30 p-2 rounded-lg bg-[var(--cp-bg-surface)] border border-[var(--cp-border-default)] flex items-center gap-1.5"
                            style={{ boxShadow: "var(--cp-shadow-elevated)" }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateCommandColor(cmd, null);
                                setColorPickerId(null);
                              }}
                              title="默认无标签"
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap transition-colors ${
                                !cmd.color
                                  ? "bg-[var(--cp-bg-subtle)] border-[var(--cp-border-strong)] text-[var(--cp-text-primary)]"
                                  : "bg-[var(--cp-bg-elevated)] border-[var(--cp-border-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
                              }`}
                            >
                              默认
                            </button>
                            {colorPresets.map((preset) => {
                              const selected = cmd.color === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  title={preset.label}
                                  onClick={() => {
                                    onUpdateCommandColor(cmd, preset.id);
                                    setColorPickerId(null);
                                  }}
                                  className={`w-4.5 h-4.5 rounded-full flex items-center justify-center transition-transform shrink-0 ${preset.dotClass} ${
                                    selected
                                      ? "ring-2 ring-offset-1 ring-[var(--cp-text-primary)] ring-offset-[var(--cp-bg-surface)] scale-110"
                                      : "opacity-85 hover:opacity-100 hover:scale-110"
                                  }`}
                                >
                                  {selected && (
                                    <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                                  )}
                                </button>
                              );
                            })}
                            <span className="w-px h-3.5 bg-[var(--cp-border-subtle)] mx-0.5" />
                            <button
                              type="button"
                              title="自定义标签文字"
                              onClick={() => {
                                setColorPickerId(null);
                                onEditColorLabels();
                              }}
                              className="p-0.5 rounded text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
                            >
                              <Tag className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {cmd.description && (
                      <p className="text-[11px] text-[var(--cp-text-muted)] truncate">
                        {cmd.description}
                      </p>
                    )}
                  </div>

                  <div
                    className={`flex items-center justify-between gap-2 pt-2 border-t border-[var(--cp-border-subtle)] ${
                      colorPreset ? "pl-1.5" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      {colorPreset && (
                        <button
                          type="button"
                          onClick={() =>
                            setColorPickerId(isPickerOpen ? null : cmd.id)
                          }
                          title="点击切换颜色标签"
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium transition-opacity hover:opacity-80 ${colorPreset.badgeClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${colorPreset.dotClass}`}
                          />
                          {colorPreset.label}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRunWithArgs(toPayload(cmd))}
                        className="px-2 py-1 rounded-md text-[11px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-subtle)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                      >
                        <SlidersHorizontal className="w-3 h-3 shrink-0" />
                        填参
                      </button>

                      {running ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenConsole(running.runId)}
                            className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-subtle)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Terminal className="w-3 h-3 shrink-0" />
                            日志
                          </button>
                          <button
                            type="button"
                            onClick={() => onStopRun(running.runId)}
                            className="px-2 py-1 rounded-md text-[11px] font-medium bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                            停止
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRunCommand(toPayload(cmd))}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                          执行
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
