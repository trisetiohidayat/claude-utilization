import { useAppStore } from '../stores/app';
import type { Section } from '../stores/app';
import { FilterBar } from './ui/FilterBar';

type FilterKey = 'skills' | 'plugins' | 'agents' | 'commands' | 'memory' | 'audit';

interface Chip {
  value: string;
  label: string;
}

interface ToolbarProps {
  filterKey: FilterKey;
  placeholder: string;
  chips?: Chip[];
}

export function Toolbar({ filterKey, placeholder, chips }: ToolbarProps) {
  const { filters, setFilter } = useAppStore();
  const activeChip = filterKey === 'skills' ? filters.skillStatus : undefined;

  return (
    <FilterBar
      value={filters[filterKey] || ''}
      placeholder={placeholder}
      onChange={(val) => setFilter(filterKey as Parameters<typeof setFilter>[0], val)}
      chips={chips}
      activeChip={activeChip}
      onChipChange={filterKey === 'skills' ? (val) => setFilter('skillStatus', val) : undefined}
    />
  );
}

export function AuditToolbar() {
  const { filters, setFilter } = useAppStore();

  return (
    <div className="audit-controls">
      <FilterBar
        value={filters.audit}
        placeholder="Search audit results"
        onChange={(val) => setFilter('audit', val)}
      />
      <div className="chips">
        <select
          className="select"
          value={filters.auditHealth}
          onChange={(e) => setFilter('auditHealth', e.target.value)}
        >
          <option value="all">All health</option>
          <option value="healthy">Healthy</option>
          <option value="warning">Warning</option>
          <option value="critical">Critical</option>
        </select>
        <select
          className="select"
          value={filters.auditRisk}
          onChange={(e) => setFilter('auditRisk', e.target.value)}
        >
          <option value="all">All risk</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
      </div>
    </div>
  );
}

export function useSection() {
  const { section, setSection } = useAppStore();
  return { section, setSection } as { section: Section; setSection: (s: Section) => void };
}
