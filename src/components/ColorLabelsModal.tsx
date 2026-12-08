import React, { useEffect, useState } from "react";
import { RotateCcw, Tag, X } from "lucide-react";
import { COMMAND_COLOR_PRESETS } from "../lib/commandColors";

interface ColorLabelsModalProps {
  open: boolean;
  colorLabels?: Record<string, string>;
  onClose: () => void;
  onSave: (colorLabels: Record<string, string>) => Promise<void>;
}

/**
 * 颜色标签文字自定义弹窗：允许用户为每种预设颜色设置自定义标签名称（留空则使用默认名称）。
 */
export const ColorLabelsModal: React.FC<ColorLabelsModalProps> = ({
  open,
  colorLabels,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, string> = {};
    for (const preset of COMMAND_COLOR_PRESETS) {
      next[preset.id] = colorLabels?.[preset.id] ?? "";
    }
    setDraft(next);
    setError(null);
  }, [open, colorLabels]);

  if (!open) return null;

  const handleResetAll = () => {
    const empty: Record<string, string> = {};
    for (const preset of COMMAND_COLOR_PRESETS) {
      empty[preset.id] = "";
    }
    setDraft(empty);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div
        className="w-full max-w-md rounded-xl bg-[var(--cp-bg-surface)] border border-[var(--cp-border-default)] overflow-hidden flex flex-col max-h-[85vh]"
        style={{ boxShadow: "var(--cp-shadow-elevated)" }}
      >
        <div className="px-4 py-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-sidebar)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="w-3.5 h-3.5 text-[var(--cp-accent-text)]" />
            <h3 className="text-[13px] font-semibold text-[var(--cp-text-primary)]">
              自定义颜色标签文字
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <p className="text-[11px] text-[var(--cp-text-muted)]">
            为颜色标签设置业务含义（如「生产」「测试」「构建」），留空则恢复默认颜色名称。
          </p>

          <div className="space-y-2">
            {COMMAND_COLOR_PRESETS.map((preset) => {
              const value = draft[preset.id] ?? "";
              const previewLabel = value.trim() || preset.label;
              return (
                <div key={preset.id} className="flex items-center gap-2.5">
                  <div className="w-24 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium max-w-full ${preset.badgeClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${preset.dotClass}`}
                      />
                      <span className="truncate">{previewLabel}</span>
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={16}
                    value={value}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [preset.id]: e.target.value }))
                    }
                    placeholder={`默认：${preset.label}`}
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none focus:border-[var(--cp-accent)] transition-colors"
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--cp-border-subtle)]">
            <button
              type="button"
              onClick={handleResetAll}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              恢复默认
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] bg-[var(--cp-bg-elevated)] hover:bg-[var(--cp-bg-subtle)] border border-[var(--cp-border-default)] transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] disabled:opacity-50 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors"
              >
                {saving ? "保存中..." : "保存"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
