import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CopyPlus,
  Edit3,
  Palette,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import type { CommandConfig, RunInstanceInfo, StartCommandPayload } from "../types";
import { COMMAND_COLOR_PRESETS, getCommandColor } from "../lib/commandColors";

interface CustomCommandsViewProps {
  commands: CommandConfig[];
  runs: RunInstanceInfo[];
  onNewCommand: () => void;
  onEditCommand: (cmd: CommandConfig) => void;
  onDuplicateCommand: (cmd: CommandConfig) => void;
  onDeleteCommand: (commandId: string) => void;
  onUpdateCommandColor: (cmd: CommandConfig, color: string | null) => void;
  onRunCommand: (payload: StartCommandPayload) => void;
  onRunWithArgs: (payload: StartCommandPayload) => void;
  onStopRun: (runId: string) => void;
  onOpenConsole: (runId: string) => void;
}

export const CustomCommandsView: React.FC<CustomCommandsViewProps> = ({
  commands,
  runs,
  onNewCommand,
  onEditCommand,
  onDuplicateCommand,
  onDeleteCommand,
  onUpdateCommandColor,
  onRunCommand,
  onRunWithArgs,
  onStopRun,
  onOpenConsole,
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

  const usedColorIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of commands) {
      if (c.color) set.add(c.color);
    }
    return set;
  }, [commands]);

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
              {COMMAND_COLOR_PRESETS.filter((p) => usedColorIds.has(p.id)).map((preset) => {
                const active = colorFilter === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={`筛选：${preset.label}`}
                    onClick={() => setColorFilter(active ? null : preset.id)}
                    className={`w-3.5 h-3.5 rounded-full transition-transform ${preset.dotClass} ${
                      active
                        ? "ring-2 ring-offset-1 ring-[var(--cp-text-primary)] ring-offset-[var(--cp-bg-elevated)] scale-110"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  />
                );
              })}
            </div>
          )}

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
            onClick={onNewCommand}
            className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            新建指令
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {filtered.length === 0 ? (
          <div className="py-12 rounded-lg border border-dashed border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)]/50 flex flex-col items-center justify-center text-center px-4">
            <div className="w-9 h-9 rounded-lg bg-[var(--cp-accent-soft)] border border-[var(--cp-accent-border)] flex items-center justify-center mb-2.5">
              <Terminal className="w-4 h-4 text-[var(--cp-accent-text)]" />
            </div>
            <div className="text-xs font-semibold text-[var(--cp-text-primary)]">
              {commands.length === 0 ? "还没有自定义终端指令" : "没有匹配的指令"}
            </div>
            {commands.length === 0 && (
              <button
                onClick={onNewCommand}
                className="mt-3 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                创建第一条指令
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filtered.map((cmd) => {
              const running = runs.find(
                (r) => r.status === "running" && r.sourceId === cmd.id
              );
              const colorPreset = getCommandColor(cmd.color);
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
                            {COMMAND_COLOR_PRESETS.map((preset) => {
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
