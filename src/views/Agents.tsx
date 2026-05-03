import { useAgents, useAgentDetail } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { FilterBar } from '../components/ui/FilterBar';
import { ListCard } from '../components/ui/ListCard';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { list } from '../utils/format';
import { useEffect, useState } from 'react';
import type { Agent } from '../api/types';

export function Agents() {
  const { data: agents = [], isLoading } = useAgents();
  const { filters, setFilter } = useAppStore();
  const [openAgent, setOpenAgent] = useState<string | null>(null);
  const { data: detail } = useAgentDetail(openAgent);
  const { openModal } = useAppStore();

  const q = filters.agents.toLowerCase();
  const rows = list<Agent>(agents).filter((a) => `${a.name} ${a.preview}`.toLowerCase().includes(q));

  const handleOpen = (name: string) => {
    setOpenAgent(name);
  };

  useEffect(() => {
    if (!openAgent || !detail) return;
    openModal(openAgent, <pre>{detail.content || ''}</pre>);
    setOpenAgent(null);
  }, [detail, openAgent, openModal]);

  return (
    <>
      <FilterBar
        value={filters.agents}
        placeholder="Search agents"
        onChange={(val) => setFilter('agents', val)}
      />
      <div className="grid cards">
        {isLoading && rows.length === 0 ? (
          <LoadingState variant="cards" rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState message="No agents found" />
        ) : (
          rows.map((a) => (
            <ListCard
              key={a.name}
              title={a.name}
              onClick={() => handleOpen(a.name)}
              ariaLabel={`Open agent detail for ${a.name}`}
              action={<span className="pill info">{a.size_kb || 0}kb</span>}
              description={a.preview || 'No preview available.'}
              meta={a.filename || ''}
            />
          ))
        )}
      </div>
    </>
  );
}
