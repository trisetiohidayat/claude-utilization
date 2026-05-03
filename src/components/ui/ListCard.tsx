import type { ReactNode } from 'react';

interface ListCardProps {
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  chips?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

export function ListCard({
  title,
  description,
  meta,
  chips,
  action,
  footer,
  className,
  onClick,
  ariaLabel,
}: ListCardProps) {
  const interactive = !!onClick;
  return (
    <article
      className={`card item${interactive ? ' clickable' : ''}${className ? ` ${className}` : ''}`}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? ariaLabel || 'Open detail' : undefined}
      style={interactive ? { cursor: 'pointer' } : undefined}
      onClick={onClick}
      onKeyDown={interactive ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      } : undefined}
    >
      <div className="item-head">
        <div className="title">{title}</div>
        {action}
      </div>
      {description && <p className="desc">{description}</p>}
      {chips}
      {meta && <div className="meta">{meta}</div>}
      {footer}
    </article>
  );
}
