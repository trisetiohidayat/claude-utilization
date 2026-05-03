import type { ReactNode } from 'react';

interface FilterChip {
  value: string;
  label: string;
}

interface FilterBarProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  chips?: FilterChip[];
  activeChip?: string;
  onChipChange?: (value: string) => void;
  actions?: ReactNode;
}

export function FilterBar({
  value,
  placeholder,
  onChange,
  chips,
  activeChip,
  onChipChange,
  actions,
}: FilterBarProps) {
  return (
    <div className="toolbar">
      <input
        className="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {(chips || actions) && (
        <div className="chips">
          {chips?.map(({ value: chipValue, label }) => (
            <button
              key={chipValue}
              className={`chip ${activeChip === chipValue ? 'active' : ''}`}
              onClick={() => onChipChange?.(chipValue)}
              type="button"
            >
              {label}
            </button>
          ))}
          {actions}
        </div>
      )}
    </div>
  );
}
