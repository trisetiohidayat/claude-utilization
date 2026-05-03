import { useSkillDetail, useSkills, useToggleSkill, useSaveSkill } from '../hooks/queries';
import { list } from '../utils/format';
import { toast } from '../components/Toast';
import { SectionHeader } from '../components/ui/SectionHeader';
import { LoadingState } from '../components/ui/LoadingState';
import { useState } from 'react';
import type { Skill } from '../api/types';

const FILE_GROUP_ORDER = ['root', 'scripts', 'agents', 'references', 'other'] as const;
type FileGroup = typeof FILE_GROUP_ORDER[number];

function groupFiles(files: string[]): Record<FileGroup, string[]> {
  const groups: Record<FileGroup, string[]> = { root: [], scripts: [], agents: [], references: [], other: [] };
  for (const f of files) {
    if (!f.includes('/')) groups.root.push(f);
    else if (f.startsWith('scripts/')) groups.scripts.push(f);
    else if (f.startsWith('agents/')) groups.agents.push(f);
    else if (f.startsWith('references/')) groups.references.push(f);
    else groups.other.push(f);
  }
  return groups;
}

export function SkillDetail({ name }: { name: string }) {
  const { data: detail, isLoading } = useSkillDetail(name);
  const { data: skills = [] } = useSkills();
  const toggleSkill = useToggleSkill();
  const saveSkill = useSaveSkill();
  const [editedContent, setEditedContent] = useState<string | null>(null);

  if (isLoading || !detail) {
    return <LoadingState variant="detail" rows={4} />;
  }

  const skillMeta = list<Skill>(skills).find((s) => s.name === name);
  const isActive = skillMeta?.status === 'active';
  const content = editedContent !== null ? editedContent : (detail.content || '');
  const isDirty = editedContent !== null && editedContent !== detail.content;
  const files = list<string>(detail.files || []);
  const tags = list<string>(skillMeta?.tags || []);
  const groups = groupFiles(files);

  const handleToggle = async () => {
    try {
      const result = await toggleSkill.mutateAsync({ name, checked: !isActive });
      toast((result as { message?: string }).message || 'Skill updated');
    } catch (e) {
      toast(String(e));
    }
  };

  const handleSave = async () => {
    if (editedContent === null) return;
    try {
      await saveSkill.mutateAsync({ name, content: editedContent });
      setEditedContent(null);
      toast('Saved');
    } catch (e) {
      toast(String(e));
    }
  };

  return (
    <div className="skill-detail">

      {/* Header */}
      <div className="skill-detail-header">
        <div className="skill-detail-title-area">
          <div className="skill-detail-name-row">
            <h1 className="skill-detail-name">{name}</h1>
            <span className={`pill ${isActive ? 'ok' : 'bad'}`}>{isActive ? 'active' : 'disabled'}</span>
          </div>
          {skillMeta?.description && (
            <p className="skill-detail-desc">{skillMeta.description}</p>
          )}
        </div>
        <label className="switch" title={isActive ? 'Disable skill' : 'Enable skill'}>
          <input
            type="checkbox"
            checked={isActive}
            onChange={handleToggle}
            disabled={toggleSkill.isPending}
          />
          <span className="slider" />
        </label>
      </div>

      {/* Attribute strip */}
      {(tags.length > 0 || skillMeta?.version || skillMeta?.allowed_tools || skillMeta?.path) && (
        <div className="skill-detail-attrs">
          {tags.length > 0 && (
            <div className="skill-detail-attr-group">
              <span className="skill-attr-label">tags</span>
              <div className="chips">
                {tags.map((t) => <span key={t} className="pill info">{t}</span>)}
              </div>
            </div>
          )}
          {skillMeta?.version && (
            <div className="skill-detail-attr-group">
              <span className="skill-attr-label">version</span>
              <code className="meta">{skillMeta.version}</code>
            </div>
          )}
          {skillMeta?.allowed_tools && (
            <div className="skill-detail-attr-group">
              <span className="skill-attr-label">tools</span>
              <code className="meta">{skillMeta.allowed_tools}</code>
            </div>
          )}
          {skillMeta?.path && (
            <div className="skill-detail-attr-group skill-detail-attr-path">
              <span className="skill-attr-label">path</span>
              <code className="meta">{skillMeta.path}</code>
            </div>
          )}
        </div>
      )}

      {/* Body: files + editor */}
      <div className="skill-detail-body">

        {/* File tree */}
        {files.length > 0 && (
          <aside className="card panel skill-files-panel">
            <SectionHeader
              title="Files"
              status={<span className="pill">{files.length}</span>}
            />
            <div className="skill-files-tree">
              {FILE_GROUP_ORDER.filter((g) => groups[g].length > 0).map((group) => (
                <div key={group} className="skill-files-group">
                  {group !== 'root' && (
                    <span className="skill-files-group-label">{group}/</span>
                  )}
                  {groups[group].map((f) => (
                    <code key={f} className="skill-file-entry">
                      {group === 'root' ? f : f.replace(`${group}/`, '')}
                    </code>
                  ))}
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Editor */}
        <section className="card panel skill-editor-panel">
          <SectionHeader
            title="SKILL.md"
            actions={
              <button
                className="btn"
                onClick={handleSave}
                disabled={!isDirty || saveSkill.isPending}
                aria-busy={saveSkill.isPending}
              >
                {saveSkill.isPending ? 'Saving…' : 'Save'}
              </button>
            }
          />
          <textarea
            className="skill-editor-ta"
            value={content}
            onChange={(e) => setEditedContent(e.target.value)}
            spellCheck={false}
          />
          {isDirty && (
            <p className="skill-editor-hint">Unsaved changes</p>
          )}
        </section>

      </div>
    </div>
  );
}
