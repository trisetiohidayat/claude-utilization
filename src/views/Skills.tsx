import { useSkills, useToggleSkill } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { FilterBar } from '../components/ui/FilterBar';
import { ListCard } from '../components/ui/ListCard';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { list } from '../utils/format';
import { toast } from '../components/Toast';
import { SkillDetail } from './SkillDetail';
import type { Skill } from '../api/types';

export function Skills() {
  const { data: skills = [], isLoading } = useSkills();
  const { filters, setFilter, selectedSkill, setSelectedSkill } = useAppStore();
  const toggleSkill = useToggleSkill();

  if (selectedSkill) {
    return <SkillDetail name={selectedSkill} />;
  }

  const q = filters.skills.toLowerCase();
  const status = filters.skillStatus;
  const rows = list<Skill>(skills).filter((s) => {
    const hay = `${s.name} ${s.description || ''} ${(s.tags || []).join(' ')}`.toLowerCase();
    return hay.includes(q) && (status === 'all' || s.status === status);
  });

  const handleToggle = async (name: string, checked: boolean) => {
    try {
      const result = await toggleSkill.mutateAsync({ name, checked });
      toast((result as { message?: string }).message || 'Skill updated');
    } catch (e) {
      toast(String(e));
    }
  };

  return (
    <>
      <FilterBar
        value={filters.skills}
        placeholder="Search skills"
        onChange={(val) => setFilter('skills', val)}
        chips={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'disabled', label: 'Disabled' },
        ]}
        activeChip={filters.skillStatus}
        onChipChange={(val) => setFilter('skillStatus', val)}
      />
      <div className="grid cards">
        {isLoading && rows.length === 0 ? (
          <LoadingState variant="cards" rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState message="No skills found" />
        ) : (
          rows.map((s) => (
            <SkillCard
              key={s.name}
              skill={s}
              onOpen={setSelectedSkill}
              onToggle={handleToggle}
            />
          ))
        )}
      </div>
    </>
  );
}

function SkillCard({
  skill,
  onOpen,
  onToggle,
}: {
  skill: Skill;
  onOpen: (name: string) => void;
  onToggle: (name: string, checked: boolean) => void;
}) {
  const active = skill.status === 'active';
  return (
    <ListCard
      title={skill.name}
      onClick={() => onOpen(skill.name)}
      ariaLabel={`Open skill detail for ${skill.name}`}
      action={(
        <label className="switch" title={`${active ? 'Disable' : 'Enable'} skill`} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            defaultChecked={active}
            onChange={(e) => onToggle(skill.name, e.target.checked)}
          />
          <span className="slider" />
        </label>
      )}
      description={skill.description || 'No description available.'}
      chips={(
        <div className="chips">
          <span className={`pill ${active ? 'ok' : 'bad'}`}>{active ? 'active' : 'disabled'}</span>
          {skill.has_scripts && <span className="pill info">scripts</span>}
          {skill.has_agents && <span className="pill violet">agents</span>}
          {skill.has_references && <span className="pill warn">references</span>}
        </div>
      )}
      meta={skill.path || ''}
    />
  );
}
