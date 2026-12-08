import React, { useEffect, useState } from "react";
import { FolderOpen, Layers, Play, Square, X } from "lucide-react";
import type { Project, ScriptAbGroup } from "../types";
import { api } from "../lib/tauri";
import { ShortcutRecorder } from "./ShortcutRecorder";

interface ScriptGroupModalProps {
  open: boolean;
  initial: ScriptAbGroup | null;
  projects: Project[];
  onClose: () => void;
  onSave: (group: ScriptAbGroup) => Promise<void>;
}

export const ScriptGroupModal: React.FC<ScriptGroupModalProps> = ({
  open,
  initial,
  projects,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [cwd, setCwd] = useState("");
  const [useShell, setUseShell] = useState(true);

  const [startCommand, setStartCommand] = useState("");
  const [startArgs, setStartArgs] = useState("");
  const [startLabel, setStartLabel] = useState("运行");

  const [stopCommand, setStopCommand] = useState("");
  const [stopArgs, setStopArgs] = useState("");
  const [stopLabel, setStopLabel] = useState("停止");

  const [toggleShortcut, setToggleShortcut] = useState<string | null>(null);
  const [startShortcut, setStartShortcut] = useState<string | null>(null);
  const [stopShortcut, setStopShortcut] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setName(initial.name);
      setDescription(initial.description);
      setProjectId(initial.projectId ?? "");
      setCwd(initial.cwd);
      setUseShell(initial.useShell);
      setStartCommand(initial.startCommand);
      setStartArgs(initial.startArgs);
      setStartLabel(initial.startLabel || "运行");
      setStopCommand(initial.stopCommand);
      setStopArgs(initial.stopArgs);
      setStopLabel(initial.stopLabel || "停止");
      setToggleShortcut(initial.toggleShortcut ?? null);
      setStartShortcut(initial.startShortcut ?? null);
      setStopShortcut(initial.stopShortcut ?? null);
    } else {
      setName("");
      setDescription("");
      setProjectId("");
      setCwd("");
      setUseShell(true);
      setStartCommand("");
      setStartArgs("");
      setStartLabel("运行");
      setStopCommand("");
      setStopArgs("");
      setStopLabel("停止");
      setToggleShortcut(null);
      setStartShortcut(null);
      setStopShortcut(null);
    }
    setError(null);
  }, [open, initial]);

  if (!open) return null;

  const selectedProject = projects.find((p) => p.id === projectId);

  const handleSelectProject = (nextId: string) => {
    setProjectId(nextId);
    const proj = projects.find((p) => p.id === nextId);
    if (proj) {
      setCwd(proj.path);
    }
  };

  const handlePickDir = async () => {
    const dir = await api.pickDirectory("选择项目工作目录");
    if (dir) setCwd(dir);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("请输入 AB 组名称");
      return;
    }
    if (!cwd.trim()) {
      setError("请选择或输入项目工作路径");
      return;
    }
    if (!startCommand.trim()) {
      setError("请输入启动脚本命令");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: initial?.id ?? "",
        name: name.trim(),
        description: description.trim(),
        projectId: projectId || null,
        cwd: cwd.trim(),
        useShell,
        env: initial?.env ?? [],
        color: initial?.color ?? null,
        startCommand: startCommand.trim(),
        startArgs: startArgs.trim(),
        startLabel: startLabel.trim() || "运行",
        stopCommand: stopCommand.trim(),
        stopArgs: stopArgs.trim(),
        stopLabel: stopLabel.trim() || "停止",
        state: initial?.state ?? "idle",
        toggleShortcut,
        startShortcut,
        stopShortcut,
        createdAt: initial?.createdAt ?? 0,
        updatedAt: Date.now(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--cp-border-default)] bg-[var(--cp-bg-elevated)] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--cp-border-default)] flex items-center justify-between bg-[var(--cp-bg-sidebar)]">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--cp-accent-text)]" />
            <h2 className="text-sm font-semibold">
              {initial ? "编辑 AB 启停指令组" : "新建 AB 启停指令组"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--cp-text-secondary)] mb-1">
                指令名称 *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：Docker 服务 / 本地代理"
                className="w-full px-3 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--cp-text-secondary)] mb-1">
                备注说明
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="可选描述..."
                className="w-full px-3 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
              />
            </div>
          </div>

          {/* 关联项目与工作目录 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--cp-text-secondary)] mb-1">
                关联项目（可选）
              </label>
              <select
                value={projectId}
                onChange={(e) => handleSelectProject(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
              >
                <option value="">自定义路径</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--cp-text-secondary)] mb-1">
                项目工作路径 (cwd) *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={cwd}
                  onChange={(e) => setCwd(e.target.value)}
                  placeholder="/path/to/project"
                  className="flex-1 px-3 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                />
                <button
                  type="button"
                  onClick={handlePickDir}
                  title="选择文件夹"
                  className="px-2.5 py-1.5 rounded-md text-xs border border-[var(--cp-border-default)] hover:bg-[var(--cp-bg-subtle)] flex items-center gap-1 shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  浏览
                </button>
              </div>
            </div>
          </div>

          {selectedProject && selectedProject.scripts.length > 0 && (
            <div className="p-2.5 rounded-lg bg-[var(--cp-bg-surface)] border border-[var(--cp-border-subtle)] space-y-1.5">
              <div className="text-[11px] text-[var(--cp-text-muted)]">
                快速填入「{selectedProject.name}」的脚本：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedProject.scripts.map((s) => (
                  <div
                    key={s.name}
                    className="inline-flex items-center rounded border border-[var(--cp-border-default)] bg-[var(--cp-bg-code)] text-[10px] font-mono overflow-hidden"
                  >
                    <span className="px-1.5 py-0.5 text-[var(--cp-text-secondary)]">
                      {s.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setStartCommand(`${selectedProject.packageManager} run ${s.name}`)
                      }
                      className="px-1.5 py-0.5 border-l border-[var(--cp-border-default)] text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft)]"
                    >
                      设为启动
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStopCommand(`${selectedProject.packageManager} run ${s.name}`)
                      }
                      className="px-1.5 py-0.5 border-l border-[var(--cp-border-default)] text-rose-500 hover:bg-rose-500/10"
                    >
                      设为停止
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* A 启动脚本 & B 停止脚本 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* A 启动脚本 */}
            <div className="p-3 rounded-lg border border-[var(--cp-accent-border)] bg-[var(--cp-accent-soft)]/25 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cp-accent-text)]">
                <Play className="w-3.5 h-3.5 fill-current" />
                A · 启动脚本
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                  启动命令 *
                </label>
                <input
                  type="text"
                  value={startCommand}
                  onChange={(e) => setStartCommand(e.target.value)}
                  placeholder="例如：docker compose up -d"
                  className="w-full px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                    附加参数
                  </label>
                  <input
                    type="text"
                    value={startArgs}
                    onChange={(e) => setStartArgs(e.target.value)}
                    placeholder="可选"
                    className="w-full px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                    按钮文案（默认 运行）
                  </label>
                  <input
                    type="text"
                    value={startLabel}
                    onChange={(e) => setStartLabel(e.target.value)}
                    placeholder="运行"
                    className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-[var(--cp-accent)]"
                  />
                </div>
              </div>
            </div>

            {/* B 停止脚本 */}
            <div className="p-3 rounded-lg border border-rose-500/25 bg-rose-500/5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <Square className="w-3.5 h-3.5 fill-current" />
                B · 停止脚本
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                  停止命令（留空则直接终止启动进程）
                </label>
                <input
                  type="text"
                  value={stopCommand}
                  onChange={(e) => setStopCommand(e.target.value)}
                  placeholder="例如：docker compose down"
                  className="w-full px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-rose-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                    附加参数
                  </label>
                  <input
                    type="text"
                    value={stopArgs}
                    onChange={(e) => setStopArgs(e.target.value)}
                    placeholder="可选"
                    className="w-full px-2.5 py-1.5 rounded-md text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                    按钮文案（默认 停止）
                  </label>
                  <input
                    type="text"
                    value={stopLabel}
                    onChange={(e) => setStopLabel(e.target.value)}
                    placeholder="停止"
                    className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--cp-text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useShell}
              onChange={(e) => setUseShell(e.target.checked)}
              className="rounded border-[var(--cp-border-default)] accent-[var(--cp-accent)]"
            />
            <span>通过 Shell 执行（推荐，支持管道、环境变量及 PATH）</span>
          </label>

          {/* 全局快捷键绑定 */}
          <div className="space-y-2 pt-1">
            <div className="text-xs font-medium text-[var(--cp-text-secondary)]">
              全局快捷键绑定（可选）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                  一键启停切换
                </label>
                <ShortcutRecorder
                  value={toggleShortcut}
                  onChange={setToggleShortcut}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                  仅触发启动
                </label>
                <ShortcutRecorder
                  value={startShortcut}
                  onChange={setStartShortcut}
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cp-text-muted)] mb-1">
                  仅触发停止
                </label>
                <ShortcutRecorder
                  value={stopShortcut}
                  onChange={setStopShortcut}
                />
              </div>
            </div>
          </div>
        </form>

        <div className="px-4 py-3 border-t border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md text-xs border border-[var(--cp-border-default)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
          >
            取消
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white disabled:opacity-50 transition-colors"
          >
            {saving ? "保存中..." : "保存 AB 组"}
          </button>
        </div>
      </div>
    </div>
  );
};
