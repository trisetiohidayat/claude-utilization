import type { ReactNode } from 'react';

interface PermissionRow {
  kind: ReactNode;
  text: ReactNode;
  action?: ReactNode;
}

interface PermissionListProps {
  rows: PermissionRow[];
  empty?: ReactNode;
  className?: string;
}

export function PermissionList({ rows, empty, className }: PermissionListProps) {
  if (rows.length === 0) {
    return empty ? <>{empty}</> : null;
  }

  return (
    <div className={`permission-list${className ? ` ${className}` : ''}`}>
      {rows.map((row, index) => (
        <div key={index} className="permission-row">
          <span className="permission-index">{index + 1}</span>
          <div>
            <div className="permission-kind">{row.kind}</div>
            <div className="permission-text">{row.text}</div>
            {row.action && <div style={{ marginTop: 10 }}>{row.action}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
