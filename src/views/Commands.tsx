import { useCommands } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { FilterBar } from '../components/ui/FilterBar';
import { ListCard } from '../components/ui/ListCard';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { list } from '../utils/format';
import type { Command } from '../api/types';

export function Commands() {
  const { data: commands = [], isLoading } = useCommands();
  const { filters, openModal, setFilter } = useAppStore();

  const q = filters.commands.toLowerCase();
  const rows = list<Command>(commands).filter((c) => `${c.name} ${c.content}`.toLowerCase().includes(q));

  return (
    <>
      <FilterBar
        value={filters.commands}
        placeholder="Search commands"
        onChange={(val) => setFilter('commands', val)}
      />
      <div className="grid cards">
        {isLoading && rows.length === 0 ? (
          <LoadingState variant="cards" rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState message="No commands found" />
        ) : (
          rows.map((c) => (
            <ListCard
              key={c.name}
              title={c.name}
              onClick={() => openModal(c.name, <pre>{c.content || ''}</pre>)}
              ariaLabel={`Open command detail for ${c.name}`}
              action={<span className="pill violet">command</span>}
              description={c.content || 'No content available.'}
              meta={c.filename || ''}
            />
          ))
        )}
      </div>
    </>
  );
}
