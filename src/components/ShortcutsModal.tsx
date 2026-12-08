import React, { useMemo, useState } from "react";
import { Keyboard, Plus, RotateCcw, Sliders, Trash2, X } from "lucide-react";
import type {
  CommandConfig,
  GlobalShortcutConfig,
  Project,
  ScriptAbGroup,
  TrayPopoverConfig,
  TrayScriptShortcut,
} from "../types";
import { ShortcutRecorder, formatShortcutDisplay } from "./ShortcutRecorder";

const IN_APP_SHORTCUT_PRESETS: Array<{ value: string; label: string }> = [
  { value: "Alt+1", label: "⌥ + 1 (Alt+1)" },
  { value: "Alt+2", label: "⌥ + 2 (Alt+2)" },
  { value: "Alt+3", label: "⌥ + 3 (Alt+3)" },
  { value: "Alt+4", label: "⌥ + 4 (Alt+4)" },
  { value: "Alt+5", label: "⌥ + 5 (Alt+5)" },
  { value: "Alt+6", label: "⌥ + 6 (Alt+6)" },
  { value: "Alt+7", label: "⌥ + 7 (Alt+7)" },
  { value: "Alt+8", label: "⌥ + 8 (Alt+8)" },
  { value: "Alt+9", label: "⌥ + 9 (Alt+9)" },
  { value: "CommandOrControl+1", label: "⌘/Ctrl + 1" },
  { value: "CommandOrControl+2", label: "⌘/Ctrl + 2" },
  { value: "CommandOrControl+3", label: "⌘/Ctrl + 3" },
  { value: "CommandOrControl+4", label: "⌘/Ctrl + 4" },
  { value: "CommandOrControl+5", label: "⌘/Ctrl + 5" },
  { value: "F1", label: "F1" },
  { value: "F2", label: "F2" },
  { value: "F3", label: "F3" },
  { value: "F4", label: "F4" },
  { value: "F5", label: "F5" },
  { value: "F6", label: "F6" },
  { value: "1", label: "数字 1（非输入态）" },
  { value: "2", label: "数字 2（非输入态）" },
  { value: "3", label: "数字 3（非输入态）" },
  { value: "4", label: "数字 4（非输入态）" },
  { value: "5", label: "数字 5（非输入态）" },
];

interface ShortcutsModalProps {
  open: boolean;
  shortcuts: GlobalShortcutConfig;
  trayConfig: TrayPopoverConfig;
  commands: CommandConfig[];
  scriptGroups: ScriptAbGroup[];
  projects: Project[];
  onClose: () => void;
  onSaveShortcuts: (next: GlobalShortcutConfig) => Promise<void>;
  onSaveTrayConfig: (next: TrayPopoverConfig) => Promise<void>;
}

interface ScriptOption {
  value: string;
  targetType: "custom" | "package_script" | "ab_group";
  targetId: string;
  label: string;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  open,
  shortcuts,
  trayConfig,
  commands,
  scriptGroups,
  projects,
  onClose,
  onSaveShortcuts,
  onSaveTrayConfig,
}) => {
  const [activeTab, setActiveTab] = useState<"global" | "popover">("global");
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const scriptOptions = useMemo<ScriptOption[]>(() => {
    const list: ScriptOption[] = [];
    for (const grp of scriptGroups) {
      list.push({
        value: `ab_group::${grp.id}`,
        targetType: "ab_group",
        targetId: grp.id,
        label: `[自定义·AB] ${grp.name}`,
      });
    }
    for (const cmd of commands) {
      list.push({
        value: `custom::${cmd.id}`,
        targetType: "custom",
        targetId: cmd.id,
        label: `[自定义] ${cmd.name}`,
      });
    }
    for (const proj of projects) {
      for (const s of proj.scripts) {
        const sid = `${proj.id}::${s.name}`;
        list.push({
          value: `package_script::${sid}`,
          targetType: "package_script",
          targetId: sid,
          label: `[项目] ${proj.name}:${s.name}`,
        });
      }
    }
    return list;
  }, [scriptGroups, commands, projects]);

  const [newTargetKey, setNewTargetKey] = useState<string>("");
  const [newShortcut, setNewShortcut] = useState<string>("Alt+1");

  if (!open) return null;

  const handleShortcutChange = async (
    field: keyof GlobalShortcutConfig,
    value: string | null
  ) => {
    setSavingKey(field);
    try {
      await onSaveShortcuts({
        ...shortcuts,
        [field]: value,
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleTrayChange = async (patch: Partial<TrayPopoverConfig>) => {
    await onSaveTrayConfig({
      ...trayConfig,
      ...patch,
    });
  };

  const handleAddScriptShortcut = async () => {
    const targetVal = newTargetKey || scriptOptions[0]?.value;
    if (!targetVal || !newShortcut) return;
    const opt = scriptOptions.find((o) => o.value === targetVal);
    if (!opt) return;

    const item: TrayScriptShortcut = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      shortcut: newShortcut,
      targetType: opt.targetType,
      targetId: opt.targetId,
    };

    const filtered = trayConfig.scriptShortcuts.filter(
      (s) => s.shortcut !== newShortcut
    );
    await handleTrayChange({
      scriptShortcuts: [...filtered, item],
    });
  };

  const handleRemoveScriptShortcut = async (id: string) => {
    await handleTrayChange({
      scriptShortcuts: trayConfig.scriptShortcuts.filter((s) => s.id !== id),
    });
  };

  const globalItems: Array<{
    key: keyof GlobalShortcutConfig;
    title: string;
    desc: string;
    recommended: string;
  }> = [
    {
      key: "toggleTrayPopover",
      title: "唤起 / 隐藏状态栏弹窗",
      desc: "全局唤起状态栏弹窗，弹出即聚焦搜索并支持应用内快捷键",
      recommended: "CommandOrControl+Shift+Space",
    },
    {
      key: "showMainWindow",
      title: "显示 / 聚焦主窗口",
      desc: "从后台或其它应用快速切回 CommandPad 主界面",
      recommended: "CommandOrControl+Shift+M",
    },
    {
      key: "stopAll",
      title: "停止全部运行脚本",
      desc: "快速一键停止所有正在运行的进程",
      recommended: "CommandOrControl+Shift+X",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-[var(--cp-border-default)] bg-[var(--cp-bg-elevated)] shadow-2xl overflow-hidden">
        {/* 顶栏 */}
        <div className="px-4 py-3 border-b border-[var(--cp-border-default)] flex items-center justify-between bg-[var(--cp-bg-sidebar)]">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[var(--cp-accent-text)]" />
            <h2 className="text-sm font-semibold">快捷键与状态栏弹窗配置</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab 切换 */}
        <div className="px-4 pt-2.5 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-surface)] flex items-center gap-2">
          <button
            onClick={() => setActiveTab("global")}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === "global"
                ? "border-[var(--cp-accent)] text-[var(--cp-accent-text)]"
                : "border-transparent text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            全局快捷键
          </button>
          <button
            onClick={() => setActiveTab("popover")}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === "popover"
                ? "border-[var(--cp-accent)] text-[var(--cp-accent-text)]"
                : "border-transparent text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            状态栏弹窗与弹窗内快捷键
          </button>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === "global" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {globalItems.map((item) => {
                const val = shortcuts[item.key] ?? null;
                return (
                  <div
                    key={item.key}
                    className="p-3 rounded-lg border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">{item.title}</div>
                        <div className="text-[11px] text-[var(--cp-text-muted)] mt-0.5">
                          {item.desc}
                        </div>
                      </div>
                      {!val && (
                        <button
                          type="button"
                          onClick={() => handleShortcutChange(item.key, item.recommended)}
                          className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)] hover:bg-[var(--cp-accent-soft-hover)] shrink-0"
                        >
                          设为推荐
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <ShortcutRecorder
                          value={val}
                          onChange={(next) => handleShortcutChange(item.key, next)}
                        />
                      </div>
                      {savingKey === item.key && (
                        <span className="text-[11px] text-[var(--cp-text-muted)]">
                          同步中...
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {/* 状态栏弹窗展示组件开关 */}
              <div className="p-3.5 rounded-lg border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] space-y-2.5">
                <div className="text-xs font-semibold">状态栏弹窗展示组件</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={trayConfig.showSearch}
                      onChange={(e) =>
                        handleTrayChange({ showSearch: e.target.checked })
                      }
                      className="rounded accent-[var(--cp-accent)]"
                    />
                    <span>模糊搜索框</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={trayConfig.showQuickLaunch}
                      onChange={(e) =>
                        handleTrayChange({ showQuickLaunch: e.target.checked })
                      }
                      className="rounded accent-[var(--cp-accent)]"
                    />
                    <span>快捷启动列表（含自定义指令与 AB 指令）</span>
                  </label>
                </div>
              </div>

              {/* 弹窗内轮换键配置（默认 Tab） */}
              <div className="p-3.5 rounded-lg border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">弹窗内轮换快捷键</div>
                    <div className="text-[11px] text-[var(--cp-text-muted)] mt-0.5">
                      状态栏弹窗打开后，按下该键进行轮换（默认 Tab）
                    </div>
                  </div>
                  {trayConfig.inAppCycleKey !== "Tab" && (
                    <button
                      type="button"
                      onClick={() => handleTrayChange({ inAppCycleKey: "Tab" })}
                      className="px-2 py-1 rounded text-[11px] border border-[var(--cp-border-default)] text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      恢复 Tab
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                      轮换按键
                    </label>
                    <ShortcutRecorder
                      value={trayConfig.inAppCycleKey || "Tab"}
                      placeholder="默认 Tab"
                      onChange={(next) =>
                        handleTrayChange({ inAppCycleKey: next || "Tab" })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                      轮换行为
                    </label>
                    <select
                      value={trayConfig.inAppCycleMode || "tab"}
                      onChange={(e) =>
                        handleTrayChange({ inAppCycleMode: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                    >
                      <option value="tab">轮换页面标签（运行中 / 启动）</option>
                      <option value="script">轮换状态栏展示的运行中脚本</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 弹窗后执行某脚本的应用内快捷键 */}
              <div className="p-3.5 rounded-lg border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] space-y-3">
                <div>
                  <div className="text-xs font-semibold">
                    弹窗后执行脚本的应用内快捷键
                  </div>
                  <div className="text-[11px] text-[var(--cp-text-muted)] mt-0.5">
                    状态栏弹窗打开时，按下绑定快捷键即可直接运行/停止对应脚本或 AB 指令（建议使用如 ⌥+1、⌘+1 或 F1 等组合键，避免与搜索输入冲突）
                  </div>
                </div>

                {scriptOptions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={newTargetKey || scriptOptions[0]?.value || ""}
                      onChange={(e) => setNewTargetKey(e.target.value)}
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                    >
                      {scriptOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newShortcut}
                      onChange={(e) => setNewShortcut(e.target.value)}
                      className="w-44 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                    >
                      {IN_APP_SHORTCUT_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!newShortcut}
                      onClick={handleAddScriptShortcut}
                      className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white disabled:opacity-40 flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加
                    </button>
                  </div>
                )}

                {trayConfig.scriptShortcuts.length === 0 ? (
                  <div className="text-[11px] text-[var(--cp-text-faint)] py-2">
                    暂未绑定弹窗内脚本快捷键
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--cp-border-subtle)] rounded-md border border-[var(--cp-border-default)] bg-[var(--cp-bg-code)]">
                    {trayConfig.scriptShortcuts.map((item) => {
                      const opt = scriptOptions.find(
                        (o) =>
                          o.targetType === item.targetType &&
                          o.targetId === item.targetId
                      );
                      return (
                        <div
                          key={item.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate">
                            {opt?.label ?? `未知目标 (${item.targetId})`}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 rounded font-mono text-[11px] bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] border border-[var(--cp-accent-border)]">
                              {formatShortcutDisplay(item.shortcut)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveScriptShortcut(item.id)}
                              className="p-1 rounded text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white transition-colors"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
