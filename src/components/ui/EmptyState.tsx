import type { ReactNode } from 'react';

interface EmptyStateProps {
  message: string;
  minHeight?: number;
  children?: ReactNode;
}

export function EmptyState({ message, minHeight, children }: EmptyStateProps) {
  return (
    <div className="empty" style={minHeight ? { minHeight } : undefined}>
      <div>
        <div>{message}</div>
        {children}
      </div>
    </div>
  );
}
