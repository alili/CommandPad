export interface CommandColorPreset {
  id: string;
  label: string;
  dotClass: string;
  barClass: string;
  cardBorderClass: string;
  tintClass: string;
  badgeClass: string;
}

export const COMMAND_COLOR_PRESETS: CommandColorPreset[] = [
  {
    id: "indigo",
    label: "靛蓝",
    dotClass: "bg-indigo-500",
    barClass: "bg-indigo-500",
    cardBorderClass: "border-indigo-500/30 hover:border-indigo-500/50",
    tintClass: "bg-indigo-500/[0.03] dark:bg-indigo-500/[0.05]",
    badgeClass:
      "bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border-indigo-500/25",
  },
  {
    id: "emerald",
    label: "翠绿",
    dotClass: "bg-emerald-500",
    barClass: "bg-emerald-500",
    cardBorderClass: "border-emerald-500/30 hover:border-emerald-500/50",
    tintClass: "bg-emerald-500/[0.03] dark:bg-emerald-500/[0.05]",
    badgeClass:
      "bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25",
  },
  {
    id: "sky",
    label: "天蓝",
    dotClass: "bg-sky-500",
    barClass: "bg-sky-500",
    cardBorderClass: "border-sky-500/30 hover:border-sky-500/50",
    tintClass: "bg-sky-500/[0.03] dark:bg-sky-500/[0.05]",
    badgeClass:
      "bg-sky-500/12 text-sky-600 dark:text-sky-300 border-sky-500/25",
  },
  {
    id: "amber",
    label: "琥珀",
    dotClass: "bg-amber-500",
    barClass: "bg-amber-500",
    cardBorderClass: "border-amber-500/35 hover:border-amber-500/55",
    tintClass: "bg-amber-500/[0.035] dark:bg-amber-500/[0.05]",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  {
    id: "rose",
    label: "玫瑰",
    dotClass: "bg-rose-500",
    barClass: "bg-rose-500",
    cardBorderClass: "border-rose-500/30 hover:border-rose-500/50",
    tintClass: "bg-rose-500/[0.03] dark:bg-rose-500/[0.05]",
    badgeClass:
      "bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25",
  },
  {
    id: "violet",
    label: "紫罗",
    dotClass: "bg-violet-500",
    barClass: "bg-violet-500",
    cardBorderClass: "border-violet-500/30 hover:border-violet-500/50",
    tintClass: "bg-violet-500/[0.03] dark:bg-violet-500/[0.05]",
    badgeClass:
      "bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/25",
  },
  {
    id: "orange",
    label: "橙色",
    dotClass: "bg-orange-500",
    barClass: "bg-orange-500",
    cardBorderClass: "border-orange-500/30 hover:border-orange-500/50",
    tintClass: "bg-orange-500/[0.03] dark:bg-orange-500/[0.05]",
    badgeClass:
      "bg-orange-500/12 text-orange-600 dark:text-orange-300 border-orange-500/25",
  },
  {
    id: "teal",
    label: "青色",
    dotClass: "bg-teal-500",
    barClass: "bg-teal-500",
    cardBorderClass: "border-teal-500/30 hover:border-teal-500/50",
    tintClass: "bg-teal-500/[0.03] dark:bg-teal-500/[0.05]",
    badgeClass:
      "bg-teal-500/12 text-teal-600 dark:text-teal-300 border-teal-500/25",
  },
];

export function getCommandColorPresets(
  customLabels?: Record<string, string>
): CommandColorPreset[] {
  if (!customLabels) return COMMAND_COLOR_PRESETS;
  return COMMAND_COLOR_PRESETS.map((preset) => {
    const custom = customLabels[preset.id]?.trim();
    return custom ? { ...preset, label: custom } : preset;
  });
}

export function getCommandColor(
  colorId?: string | null,
  customLabels?: Record<string, string>
): CommandColorPreset | null {
  if (!colorId) return null;
  const preset = COMMAND_COLOR_PRESETS.find((c) => c.id === colorId);
  if (!preset) return null;
  const custom = customLabels?.[preset.id]?.trim();
  return custom ? { ...preset, label: custom } : preset;
}
