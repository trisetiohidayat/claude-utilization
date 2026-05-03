import { formatShort } from '../utils/format';

interface BarProps {
  label: string;
  value: number;
  max: number;
  tone?: string;
  formatFn?: (v: number) => string;
}

export function Bar({ label, value, max, tone, formatFn }: BarProps) {
  const width = Math.max(2, Math.round((value || 0) / Math.max(max || 1, 1) * 100));
  const display = formatFn ? formatFn(value) : formatShort(value);
  return (
    <div className="bar-row">
      <span>{label}</span>
      <div className="track">
        <div className="fill" style={{ '--w': `${width}%` } as React.CSSProperties} />
      </div>
      <strong className={tone}>{display}</strong>
    </div>
  );
}
