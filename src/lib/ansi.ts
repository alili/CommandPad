export interface AnsiSegment {
  text: string;
  color?: string;
  bgColor?: string;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const DARK_STANDARD_COLORS: Record<number, string> = {
  30: "#4b5563",
  31: "#f87171",
  32: "#4ade80",
  33: "#facc15",
  34: "#60a5fa",
  35: "#c084fc",
  36: "#22d3ee",
  37: "#e5e7eb",
  90: "#9ca3af",
  91: "#fca5a5",
  92: "#86efac",
  93: "#fde047",
  94: "#93c5fd",
  95: "#d8b4fe",
  96: "#67e8f9",
  97: "#ffffff",
};

const LIGHT_STANDARD_COLORS: Record<number, string> = {
  30: "#1e293b",
  31: "#dc2626",
  32: "#15803d",
  33: "#b45309",
  34: "#2563eb",
  35: "#7e22ce",
  36: "#0e7490",
  37: "#334155",
  90: "#64748b",
  91: "#ef4444",
  92: "#16a34a",
  93: "#d97706",
  94: "#3b82f6",
  95: "#9333ea",
  96: "#0891b2",
  97: "#0f172a",
};

const DARK_BG_COLORS: Record<number, string> = {
  40: "#1f2937",
  41: "#991b1b",
  42: "#166534",
  43: "#854d0e",
  44: "#1e40af",
  45: "#6b21a8",
  46: "#155e75",
  47: "#d1d5db",
  100: "#374151",
  101: "#dc2626",
  102: "#16a34a",
  103: "#ca8a04",
  104: "#2563eb",
  105: "#9333ea",
  106: "#0891b2",
  107: "#f3f4f6",
};

const LIGHT_BG_COLORS: Record<number, string> = {
  40: "#e2e8f0",
  41: "#fee2e2",
  42: "#dcfce7",
  43: "#fef3c7",
  44: "#dbeafe",
  45: "#f3e8ff",
  46: "#cffafe",
  47: "#f1f5f9",
  100: "#cbd5e1",
  101: "#fecaca",
  102: "#bbf7d0",
  103: "#fde68a",
  104: "#bfdbfe",
  105: "#e9d5ff",
  106: "#a5f3fc",
  107: "#f8fafc",
};

function ansi256ToHex(n: number, theme: "light" | "dark"): string {
  const base16Dark = [
    "#1f2937", "#ef4444", "#22c55e", "#eab308", "#3b82f6", "#a855f7", "#06b6d4", "#e5e7eb",
    "#6b7280", "#f87171", "#4ade80", "#facc15", "#60a5fa", "#c084fc", "#22d3ee", "#ffffff",
  ];
  const base16Light = [
    "#1e293b", "#dc2626", "#15803d", "#b45309", "#2563eb", "#7e22ce", "#0e7490", "#334155",
    "#64748b", "#ef4444", "#16a34a", "#d97706", "#3b82f6", "#9333ea", "#0891b2", "#0f172a",
  ];
  if (n < 16) {
    return (theme === "light" ? base16Light[n] : base16Dark[n]) ?? "#334155";
  }
  if (n >= 232) {
    const gray = Math.round((n - 232) * 10 + 8);
    // 浅色模式下避免过浅的灰白文字看不清
    const adjusted = theme === "light" ? Math.min(gray, 120) : gray;
    const hex = adjusted.toString(16).padStart(2, "0");
    return `#${hex}${hex}${hex}`;
  }
  const idx = n - 16;
  const r = Math.floor(idx / 36);
  const g = Math.floor((idx % 36) / 6);
  const b = idx % 6;
  const toVal = (c: number) => {
    const v = c === 0 ? 0 : c * 40 + 55;
    return theme === "light" ? Math.round(v * 0.78) : v;
  };
  const hex = (v: number) => v.toString(16).padStart(2, "0");
  return `#${hex(toVal(r))}${hex(toVal(g))}${hex(toVal(b))}`;
}

const ANSI_REGEX = /\x1b\[([0-9;]*)m|\x1b\[[0-9;?]*[A-Za-z]/g;

export function parseAnsiLine(
  input: string,
  theme: "light" | "dark" = "dark"
): AnsiSegment[] {
  const stdColors = theme === "light" ? LIGHT_STANDARD_COLORS : DARK_STANDARD_COLORS;
  const bgColors = theme === "light" ? LIGHT_BG_COLORS : DARK_BG_COLORS;
  const segments: AnsiSegment[] = [];
  let state: Omit<AnsiSegment, "text"> = {};
  let lastIndex = 0;

  for (const match of input.matchAll(ANSI_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ text: input.slice(lastIndex, idx), ...state });
    }
    lastIndex = idx + match[0].length;

    const sgrParams = match[1];
    if (sgrParams === undefined) {
      continue;
    }

    const codes = sgrParams === "" ? [0] : sgrParams.split(";").map((x) => parseInt(x, 10));
    let i = 0;
    while (i < codes.length) {
      const code = Number.isNaN(codes[i]) ? 0 : codes[i];
      if (code === 0) {
        state = {};
      } else if (code === 1) {
        state = { ...state, bold: true };
      } else if (code === 2) {
        state = { ...state, dim: true };
      } else if (code === 3) {
        state = { ...state, italic: true };
      } else if (code === 4) {
        state = { ...state, underline: true };
      } else if (code === 22) {
        state = { ...state, bold: false, dim: false };
      } else if (code === 23) {
        state = { ...state, italic: false };
      } else if (code === 24) {
        state = { ...state, underline: false };
      } else if (code === 39) {
        state = { ...state, color: undefined };
      } else if (code === 49) {
        state = { ...state, bgColor: undefined };
      } else if (stdColors[code]) {
        state = { ...state, color: stdColors[code] };
      } else if (bgColors[code]) {
        state = { ...state, bgColor: bgColors[code] };
      } else if (code === 38 && codes[i + 1] === 5 && codes[i + 2] !== undefined) {
        state = { ...state, color: ansi256ToHex(codes[i + 2], theme) };
        i += 2;
      } else if (code === 48 && codes[i + 1] === 5 && codes[i + 2] !== undefined) {
        state = { ...state, bgColor: ansi256ToHex(codes[i + 2], theme) };
        i += 2;
      }
      i += 1;
    }
  }

  if (lastIndex < input.length) {
    segments.push({ text: input.slice(lastIndex), ...state });
  }
  if (segments.length === 0) {
    segments.push({ text: "" });
  }
  return segments;
}

export function stripAnsi(input: string): string {
  return input.replace(ANSI_REGEX, "");
}
