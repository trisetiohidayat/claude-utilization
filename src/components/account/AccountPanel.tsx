import type { ReactNode } from 'react';
import { DetailBox } from '../ui/DetailBox';

export interface AccountField {
  label: ReactNode;
  value: ReactNode;
}

interface AccountPanelProps {
  title: ReactNode;
  note?: ReactNode;
  status?: ReactNode;
  items: AccountField[];
  emptyMessage?: ReactNode;
  className?: string;
}

export function AccountPanel({ title, note, status, items, emptyMessage, className }: AccountPanelProps) {
  return (
    <DetailBox title={title} note={note} status={status} className={className}>
      {items.length ? (
        <dl className="account-list">
          {items.map((item, index) => (
            <div key={index}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="empty">{emptyMessage || 'No details available'}</div>
      )}
    </DetailBox>
  );
}
