import type { ReactNode } from 'react';

interface TableWrapperProps {
  children: ReactNode;
  className?: string;
}

export function TableWrapper({ children, className }: TableWrapperProps) {
  return (
    <div className={`table-wrap${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}
