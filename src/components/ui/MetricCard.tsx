import type { CSSProperties, ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: ReactNode;
  valueStyle?: CSSProperties;
  className?: string;
}

export function MetricCard({ label, value, valueStyle, className }: MetricCardProps) {
  return (
    <article className={`card kpi${className ? ` ${className}` : ''}`}>
      <div className="value" style={valueStyle}>{value}</div>
      <div className="label">{label}</div>
    </article>
  );
}
