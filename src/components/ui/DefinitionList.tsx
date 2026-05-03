import type { ReactNode } from 'react';

interface DefinitionItem {
  label: ReactNode;
  value: ReactNode;
}

interface DefinitionListProps {
  items: DefinitionItem[];
  className?: string;
}

export function DefinitionList({ items, className }: DefinitionListProps) {
  return (
    <dl className={`audit-param-list definition-list${className ? ` ${className}` : ''}`}>
      {items.map((item, index) => (
        <div key={index} className="definition-list-row">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
