import type { ReactNode } from 'react';

interface ActionPaneProps {
  children: ReactNode;
}

export function ActionPane({ children }: ActionPaneProps) {
  return (
    <div className="action-pane">
      {children}
    </div>
  );
}
