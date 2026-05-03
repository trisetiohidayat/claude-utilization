import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  status?: ReactNode;
  backLabel?: string;
  onBack?: () => void;
}

export function PageHeader({ eyebrow, title, subtitle, actions, status, backLabel = 'Back', onBack }: PageHeaderProps) {
  return (
    <header className="topbar">
      <div className="topbar-title-row">
        {onBack && (
          <button className="btn topbar-back" onClick={onBack} title={backLabel} aria-label={backLabel}>
            <svg className="icon"><use href="#i-chevron-left" /></svg>
            <span>{backLabel}</span>
          </button>
        )}
        <div className="topbar-title-copy">
          {eyebrow && <div className="page-header-eyebrow">{eyebrow}</div>}
          {status && <div className="page-header-status">{status}</div>}
          <h1>{title}</h1>
          <p className="subtitle">{subtitle}</p>
        </div>
      </div>
      {actions}
    </header>
  );
}
