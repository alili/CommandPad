import React, { useEffect, useState } from "react";
import { Check, FolderOpen, Plus, Tag, Trash2, X } from "lucide-react";
import type { CommandConfig, EnvVar } from "../types";
import { api } from "../lib/tauri";
import { getCommandColorPresets } from "../lib/commandColors";

interface CommandModalProps {
  open: boolean;
  initial?: CommandConfig | null;
  colorLabels?: Record<string, string>;
  onEditColorLabels?: () => void;
  onClose: () => void;
  onSave: (cmd: CommandConfig) => Promise<void>;
}

export const CommandModal: React.FC<CommandModalProps> = ({
  open,
  initial,
  colorLabels,
  onEditColorLabels,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cwd, setCwd] = useState("");
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");
  const [useShell, setUseShell] = useState(true);
  const [env, setEnv] = useState<EnvVar[]>([]);
  const [color, setColor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setName(initial.name);
      setDescription(initial.description);
      setCwd(initial.cwd);
      setCommand(initial.command);
      setArgs(initial.args);
      setUseShell(initial.useShell);
      setEnv(initial.env ?? []);
      setColor(initial.color ?? null);
    } else {
      setName("");
      setDescription("");
      setCwd("");
      setCommand("");
      setArgs("");
      setUseShell(true);
      setEnv([]);
      setColor(null);
    }
    setError(null);
  }, [open, initial]);

  if (!open) return null;

  const handlePickDir = async () => {
    const dir = await api.pickDirectory("选择指令工作目录");
    if (dir) setCwd(dir);
  };

  const handleAddEnv = () => setEnv((prev) => [...prev, { key: "", value: "" }]);
  const handleRemoveEnv = (idx: number) =>
    setEnv((prev) => prev.filter((_, i) => i !== idx));
  const handleEnvChange = (idx: number, field: "key" | "value", val: string) =>
    setEnv((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !command.trim() || !cwd.trim()) {
      setError("请填写指令名称、执行命令和工作目录");
      return;
    }
    setSaving(true);
    try {
      const now = Date.now();
      await onSave({
        id: initial?.id ?? "",
        name: name.trim(),
        description: description.trim(),
        command: command.trim(),
        args: args.trim(),
        cwd: cwd.trim(),
        useShell,
        env: env.filter((item) => item.key.trim().length > 0),
        color,
        projectId: initial?.projectId ?? null,
        createdAt: initial?.createdAt ?? now,
        updatedAt: now,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const previewLine = [command.trim(), args.trim()].filter(Boolean).join(" ") || "...";

  const inputClass =
    "w-full px-3 py-2 rounded-lg text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none focus:border-[var(--cp-accent)] transition-colors";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div
        className="w-full max-w-xl rounded-xl bg-[var(--cp-bg-surface)] border border-[var(--cp-border-default)] overflow-hidden flex flex-col max-h-[90vh]"
        style={{ boxShadow: "var(--cp-shadow-elevated)" }}
      >
        <div className="px-4 py-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-sidebar)] flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-[var(--cp-text-primary)]">
            {initial?.id ? "编辑指令配置" : "新建终端指令"}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
                指令名称 *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：本地静态服务器"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
                备注说明
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="可选用途说明"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
              工作路径 (Working Directory) *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={cwd}
                onChange={(e) => setCwd(e.target.value)}
                placeholder="/Users/name/projects/my-app"
                className={`${inputClass} font-mono flex-1`}
              />
              <button
                type="button"
                onClick={handlePickDir}
                className="px-3 py-2 rounded-lg border border-[var(--cp-border-default)] bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] flex items-center gap-1.5 transition-colors shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                选择文件夹
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
                执行命令 *
              </label>
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="例如：python3 -m http.server"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
                默认参数
              </label>
              <input
                type="text"
                value={args}
                onChange={(e) => setArgs(e.target.value)}
                placeholder="例如：8080 --bind 127.0.0.1"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          {/* 卡片颜色标签 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium text-[var(--cp-text-secondary)]">
                卡片颜色标签
              </label>
              {onEditColorLabels && (
                <button
                  type="button"
                  onClick={onEditColorLabels}
                  className="text-[11px] text-[var(--cp-accent-text)] hover:underline flex items-center gap-1"
                >
                  <Tag className="w-3 h-3" />
                  自定义标签文字
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setColor(null)}
                title="默认无标签"
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  !color
                    ? "bg-[var(--cp-bg-subtle)] border-[var(--cp-border-strong)] text-[var(--cp-text-primary)]"
                    : "bg-[var(--cp-bg-elevated)] border-[var(--cp-border-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
                }`}
              >
                默认
              </button>
              {getCommandColorPresets(colorLabels).map((preset) => {
                const selected = color === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setColor(preset.id)}
                    title={preset.label}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      selected
                        ? `${preset.badgeClass} ring-1 ring-[var(--cp-text-primary)]/40`
                        : "bg-[var(--cp-bg-elevated)] border-[var(--cp-border-subtle)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:border-[var(--cp-border-default)]"
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${preset.dotClass}`} />
                    <span>{preset.label}</span>
                    {selected && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-[var(--cp-bg-elevated)] border border-[var(--cp-border-subtle)]">
            <div>
              <div className="text-xs font-medium text-[var(--cp-text-primary)]">
                通过 Shell 执行 (zsh / sh)
              </div>
              <div className="text-[11px] text-[var(--cp-text-muted)]">
                开启后支持管道、通配符、多条命令拼接（&&）与环境变量展开
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={useShell}
              onClick={() => setUseShell((v) => !v)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
                useShell
                  ? "bg-[var(--cp-accent)] border-[var(--cp-accent)]"
                  : "bg-[var(--cp-bg-subtle)] border-[var(--cp-border-default)]"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform mt-0.25 ${
                  useShell ? "translate-x-4 ml-0.5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {/* 环境变量 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium text-[var(--cp-text-secondary)]">
                环境变量 (Env)
              </label>
              <button
                type="button"
                onClick={handleAddEnv}
                className="text-xs text-[var(--cp-accent-text)] hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                添加变量
              </button>
            </div>
            {env.length > 0 && (
              <div className="space-y-2">
                {env.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.key}
                      onChange={(e) => handleEnvChange(idx, "key", e.target.value)}
                      placeholder="KEY"
                      className="w-2/5 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent)]"
                    />
                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) => handleEnvChange(idx, "value", e.target.value)}
                      placeholder="VALUE"
                      className="flex-1 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveEnv(idx)}
                      className="p-1.5 rounded-md text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 实时预览 */}
          <div className="rounded-lg bg-[var(--cp-bg-terminal)] border border-[var(--cp-border-default)] p-2.5">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--cp-text-muted)] mb-1">
              命令行预览
            </div>
            <div className="font-mono text-xs text-emerald-600 dark:text-emerald-400 break-all">
              <span className="text-[var(--cp-text-faint)]">{cwd || "~"} $ </span>
              {previewLine}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[var(--cp-border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white disabled:opacity-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors"
            >
              {saving ? "保存中..." : "保存配置"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
