type ChipTone = 'good' | 'warn' | 'bad' | 'neutral' | 'critical' | 'watch' | 'review';

interface StatusChipProps {
  tone: ChipTone;
  label: string;
  value?: string;
  className?: string;
}

const CHIP_TONE_CLASS: Record<ChipTone, string> = {
  good: 'is-good',
  watch: 'is-warn',
  warn: 'is-warn',
  review: 'is-review',
  bad: 'is-bad',
  neutral: 'is-neutral',
  critical: 'is-critical',
};

export function StatusChip({ tone, label, value, className }: StatusChipProps) {
  const toneClass = CHIP_TONE_CLASS[tone];

  if (value === undefined) {
    return (
      <span className={`status-chip ${toneClass}${className ? ` ${className}` : ''}`} data-tone={tone}>
        {label}
      </span>
    );
  }

  return (
    <div className={`status-chip status-chip-stack ${toneClass}${className ? ` ${className}` : ''}`} data-tone={tone}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export type { ChipTone };
