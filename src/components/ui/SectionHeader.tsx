import type { ReactNode } from 'react';

interface SectionHeaderProps {
  title: ReactNode;
  note?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, note, status, actions, className }: SectionHeaderProps) {
  return (
    <div className={`panel-head${className ? ` ${className}` : ''}`}>
      <div>
        <h2>{title}</h2>
        {note && <p className="panel-note">{note}</p>}
      </div>
      <div className="section-header-actions">
        {status}
        {actions}
      </div>
    </div>
  );
}
