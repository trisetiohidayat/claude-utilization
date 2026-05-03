import type { ReactNode } from 'react';

interface DetailBoxProps {
  title: ReactNode;
  note?: ReactNode;
  status?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function DetailBox({ title, note, status, children, className }: DetailBoxProps) {
  return (
    <section className={`detail-box${className ? ` ${className}` : ''}`}>
      <div className="detail-box-head">
        <div className="detail-box-copy">
          <h3>{title}</h3>
          {note && <p className="panel-note" style={{ marginTop: 8 }}>{note}</p>}
        </div>
        {status && <div className="detail-box-status">{status}</div>}
      </div>
      {children}
    </section>
  );
}
