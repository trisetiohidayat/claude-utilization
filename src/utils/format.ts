export function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function obj<T = Record<string, unknown>>(value: unknown): T {
  return (value && typeof value === 'object' && !Array.isArray(value)) ? (value as T) : ({} as T);
}

export function format(value: unknown): string {
  return new Intl.NumberFormat('en-US').format(Number(value) || 0);
}

export function formatShort(value: unknown): string {
  const n = Number(value) || 0;
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}

export function formatN(value: unknown): string {
  const v = Number(value) || 0;
  if (v >= 1e12) return (v / 1e12).toFixed(2) + 'T';
  if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return Math.round(v / 1e3) + 'K';
  return String(v);
}

export function formatBytes(value: unknown): string {
  let bytes = Number(value) || 0;
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return `${bytes >= 10 || i === 0 ? bytes.toFixed(0) : bytes.toFixed(1)} ${units[i]}`;
}

export function modelUsageTotal(usage: unknown): number {
  if (typeof usage === 'number') return usage;
  const d = obj<Record<string, unknown>>(usage);
  return (
    Number(d.inputTokens || 0) +
    Number(d.outputTokens || 0) +
    Number(d.cacheReadInputTokens || 0) +
    Number(d.cacheCreationInputTokens || 0)
  );
}

export function dailyActivityTotal(day: Record<string, unknown>): number {
  return Number(day.messageCount ?? day.messages ?? day.count ?? day.total ?? 0);
}

export function shortProject(path: string): string {
  const parts = String(path || '').split('/').filter(Boolean);
  return parts.slice(-2).join('/') || path;
}

export function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}

function formatYmdParts(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const pick = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}:${pick('second')}`;
}

export function localDateTime(value?: string): string {
  if (!value) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatYmdParts(date);
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';
}

export function cleanProject(p: string): string {
  return p.replace(/^-Users-[^-]+-/, '').replace(/-/g, '/') || p;
}
