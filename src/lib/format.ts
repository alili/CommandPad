export function formatMemory(mb: number): string {
  if (!Number.isFinite(mb) || mb <= 0) return "0 MB";
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export function formatCpu(cpu: number): string {
  if (!Number.isFinite(cpu) || cpu <= 0) return "0.0%";
  return `${cpu.toFixed(1)}%`;
}

export function formatDuration(startedAt: number, endedAt?: number | null, now?: number): string {
  const end = endedAt ?? now ?? Date.now();
  const totalSec = Math.max(0, Math.floor((end - startedAt) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (h > 0) {
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function shortenPath(fullPath: string): string {
  if (!fullPath) return "";
  const match = fullPath.match(/^\/Users\/[^/]+(\/.*)?$/);
  if (match) {
    return `~${match[1] ?? ""}`;
  }
  return fullPath;
}
