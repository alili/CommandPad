import React, { useEffect, useState } from "react";
import { Keyboard, X } from "lucide-react";

interface ShortcutRecorderProps {
  value?: string | null;
  placeholder?: string;
  onChange: (next: string | null) => void;
}

const MODIFIER_CODES = new Set([
  "MetaLeft",
  "MetaRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "ShiftLeft",
  "ShiftRight",
]);

function codeToShortcutKey(code: string, fallbackKey: string): string | null {
  if (code.startsWith("Key") && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith("Digit") && code.length === 6) {
    return code.slice(5);
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }
  const map: Record<string, string> = {
    Space: "Space",
    Enter: "Enter",
    Tab: "Tab",
    Backspace: "Backspace",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backquote: "`",
  };
  if (map[code]) return map[code];
  if (fallbackKey && fallbackKey.length === 1) {
    return fallbackKey.toUpperCase();
  }
  return null;
}

export function formatShortcutDisplay(raw?: string | null): string {
  if (!raw) return "";
  const isMac =
    typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/i.test(navigator.platform);
  return raw
    .split("+")
    .map((part) => {
      const p = part.trim();
      if (p === "CommandOrControl" || p === "Super") return isMac ? "⌘" : "Ctrl";
      if (p === "Control") return isMac ? "⌃" : "Ctrl";
      if (p === "Alt") return isMac ? "⌥" : "Alt";
      if (p === "Shift") return isMac ? "⇧" : "Shift";
      if (p === "Up") return "↑";
      if (p === "Down") return "↓";
      if (p === "Left") return "←";
      if (p === "Right") return "→";
      return p;
    })
    .join(" + ");
}

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({
  value,
  placeholder = "点击录制快捷键",
  onChange,
}) => {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!recording) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecording(false);
        return;
      }

      if (MODIFIER_CODES.has(e.code)) {
        return;
      }

      const mainKey = codeToShortcutKey(e.code, e.key);
      if (!mainKey) return;

      const parts: string[] = [];
      if (e.metaKey && e.ctrlKey) {
        parts.push("Control", "Super");
      } else if (e.metaKey || e.ctrlKey) {
        parts.push("CommandOrControl");
      }
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");
      parts.push(mainKey);

      const formatted = parts.join("+");
      setRecording(false);
      onChange(formatted);
    };

    const handleBlur = () => setRecording(false);

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
    };
  }, [recording, onChange]);

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setRecording((v) => !v)}
        className={`flex-1 min-w-[150px] px-2.5 py-1.5 rounded-md border text-xs font-mono flex items-center justify-between gap-2 transition-colors ${
          recording
            ? "border-[var(--cp-accent)] bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] ring-2 ring-[var(--cp-accent)]/20"
            : "border-[var(--cp-border-default)] bg-[var(--cp-bg-code)] text-[var(--cp-text-primary)] hover:border-[var(--cp-border-strong)]"
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">
          <Keyboard className="w-3.5 h-3.5 shrink-0 opacity-70" />
          <span className="truncate">
            {recording
              ? "请按下组合键 (Esc取消)..."
              : value
              ? formatShortcutDisplay(value)
              : placeholder}
          </span>
        </span>
      </button>
      {value && !recording && (
        <button
          type="button"
          onClick={() => onChange(null)}
          title="清除快捷键"
          className="p-1.5 rounded-md border border-[var(--cp-border-default)] text-[var(--cp-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
