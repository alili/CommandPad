import React, { useEffect, useState } from "react";
import { Play, X } from "lucide-react";
import type { StartCommandPayload } from "../types";

interface RunWithArgsModalProps {
  payload: StartCommandPayload | null;
  onClose: () => void;
  onConfirm: (finalPayload: StartCommandPayload) => Promise<void>;
}

export const RunWithArgsModal: React.FC<RunWithArgsModalProps> = ({
  payload,
  onClose,
  onConfirm,
}) => {
  const [args, setArgs] = useState("");
  const [cwd, setCwd] = useState("");
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (payload) {
      setArgs(payload.args);
      setCwd(payload.cwd);
    }
  }, [payload]);

  if (!payload) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      await onConfirm({ ...payload, args: args.trim(), cwd: cwd.trim() });
      onClose();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div
        className="w-full max-w-md rounded-xl bg-[var(--cp-bg-surface)] border border-[var(--cp-border-default)] overflow-hidden"
        style={{ boxShadow: "var(--cp-shadow-elevated)" }}
      >
        <div className="px-4 py-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-bg-sidebar)] flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-[var(--cp-text-primary)] truncate">
            带参数执行 · {payload.name}
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div>
            <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
              基础命令
            </label>
            <div className="px-3 py-2 rounded-lg bg-[var(--cp-bg-code)] border border-[var(--cp-border-subtle)] font-mono text-xs text-[var(--cp-text-secondary)]">
              <span className="text-[var(--cp-text-faint)] select-none">$ </span>
              {payload.command}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
              输入参数 (Args)
            </label>
            <input
              type="text"
              autoFocus
              value={args}
              onChange={(e) => setArgs(e.target.value)}
              placeholder="例如：--port 3001 --host"
              className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-faint)] focus:outline-none focus:border-[var(--cp-accent)] transition-colors"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1.5">
              执行路径
            </label>
            <input
              type="text"
              value={cwd}
              onChange={(e) => setCwd(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[var(--cp-bg-code)] border border-[var(--cp-border-default)] text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent)] transition-colors"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-[var(--cp-border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={running}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              立即执行
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
