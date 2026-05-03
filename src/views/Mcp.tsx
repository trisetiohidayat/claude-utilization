import { useMcpData, useMcpDetail, useToggleMcp, useRefetchAll } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { list, obj, format } from '../utils/format';
import { toast } from '../components/Toast';
import { SectionHeader } from '../components/ui/SectionHeader';
import { ListCard } from '../components/ui/ListCard';
import { LoadingState } from '../components/ui/LoadingState';
import { PermissionList } from '../components/ui/PermissionList';
import { DetailBox } from '../components/ui/DetailBox';
import { ActionPane } from '../components/ActionPane';
import type { McpServer } from '../api/types';
import { useState } from 'react';

function mcpStatusLabel(cfg: McpServer): string {
  const activeCount = Number(cfg.active_count || list(cfg.active_in).length || 0);
  if (cfg.active_in_current_project) return 'this project';
  if (activeCount > 0) return `${activeCount} project${activeCount === 1 ? '' : 's'}`;
  if (cfg.user_defined) return 'user';
  if (cfg.project_defined) return 'project config';
  return 'inactive';
}

function mcpStatusClass(cfg: McpServer): string {
  const label = mcpStatusLabel(cfg);
  if (label === 'inactive') return 'bad';
  if (label === 'project config') return 'warn';
  return 'ok';
}

function mcpScopeLabel(cfg: McpServer): string {
  const labels: string[] = [];
  if (cfg.user_defined) labels.push('user');
  if (cfg.project_defined) labels.push('project');
  return labels.join(', ') || 'unscoped';
}

export function Mcp() {
  const { selectedMcp, setSelectedMcp } = useAppStore();

  if (selectedMcp) {
    return <McpDetail name={selectedMcp} />;
  }

  return <McpList onSelect={(name) => setSelectedMcp(name, { name })} />;
}

function McpList({ onSelect }: { onSelect: (name: string) => void }) {
  const { data: mcpData, isLoading } = useMcpData();
  const servers = obj(mcpData).servers || {};
  const rows = Object.entries(servers);

  return (
    <>
      <SectionHeader
        title="MCP Registry"
        note="Server definitions, scope, and project activation."
        status={<span className="pill info">{format(rows.length)}</span>}
      />
      <div className="grid cards">
        {isLoading && rows.length === 0 ? (
          <LoadingState variant="cards" rows={6} />
        ) : rows.length === 0 ? (
          <div className="empty">No MCP servers configured</div>
        ) : (
          rows.map(([name, cfg]) => (
            <ListCard
              key={name}
              title={name}
              onClick={() => onSelect(name)}
              ariaLabel={`Open MCP detail for ${name}`}
              action={<span className={`pill ${mcpStatusClass(cfg)}`}>{mcpStatusLabel(cfg)}</span>}
              description={cfg.url ? `url: ${cfg.url}` : `command: ${cfg.command || 'unknown'}`}
              meta={(
                <>
                  <div>type: {cfg.type || 'stdio'}</div>
                  <div>scope: {mcpScopeLabel(cfg)}</div>
                  <div>defined in: {format(cfg.defined_count || 0)} location(s)</div>
                  <div>active in: {format(cfg.active_count || 0)} project(s)</div>
                </>
              )}
            />
          ))
        )}
      </div>
    </>
  );
}

function McpDetail({ name }: { name: string }) {
  const { data: detail, isLoading } = useMcpDetail(name);
  const toggleMcp = useToggleMcp();
  const refetchAll = useRefetchAll();
  const { openModal, closeModal } = useAppStore();
  const [projectPath, setProjectPath] = useState('');

  if (isLoading || !detail) {
    return (
      <>
        <LoadingState variant="detail" rows={4} />
      </>
    );
  }

  const definedIn = list<{ label?: string; key?: string; path?: string }>(detail.defined_in);
  const activeIn = list<string>(detail.active_in);
  const config = { command: detail.command || '', url: detail.url || '', args: list(detail.args), env: obj(detail.env) };

  const handleAddToProject = async () => {
    if (!projectPath.trim()) {
      toast('Project path required');
      return;
    }
    try {
      const result = await toggleMcp.mutateAsync({ name, project_path: projectPath, action: 'enable' });
      toast((result as { message?: string }).message || 'MCP added to project');
      setProjectPath('');
      closeModal();
      refetchAll();
    } catch (e) {
      toast(String(e));
    }
  };

  const openAddToProjectModal = () => {
    openModal(
      'Add to Project',
      <div className="add-project-form">
        <div className="form-field">
          <label>Project path</label>
          <input
            type="text"
            placeholder="/path/to/project"
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
            className="form-input"
          />
          <p className="form-hint">Absolute path to project folder</p>
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" onClick={handleAddToProject}>
            Add
          </button>
          <button className="btn" onClick={closeModal}>
            Cancel
          </button>
        </div>
      </div>
    );
  };

  const handleToggle = async (projectPath: string, action: 'enable' | 'disable') => {
    try {
      const result = await toggleMcp.mutateAsync({ name, project_path: projectPath, action });
      toast((result as { message?: string }).message || 'MCP updated');
      refetchAll();
    } catch (e) {
      toast(String(e));
    }
  };

  const openDefinitionDetail = (item: { label?: string; key?: string; path?: string }) => {
    openModal(
      `Definition: ${item.label || item.key || 'Unknown'}`,
      <div className="detail-modal">
        <div className="detail-field">
          <label>Type</label>
          <p>{item.label || item.key || 'unknown'}</p>
        </div>
        <div className="detail-field">
          <label>Path</label>
          <p className="mono">{item.path || '-'}</p>
        </div>
      </div>
    );
  };

  const openProjectDetail = (path: string) => {
    openModal(
      `Project: ${path}`,
      <div className="detail-modal">
        <div className="detail-field">
          <label>Path</label>
          <p className="mono">{path}</p>
        </div>
        <div className="detail-field">
          <label>MCP Config</label>
          <pre>{JSON.stringify(config, null, 2)}</pre>
        </div>
      </div>
    );
  };

  return (
    <>
      <ActionPane>
        <button className="btn" onClick={openAddToProjectModal}>
          Add to Project
        </button>
      </ActionPane>
      <div className="detail-container">
        <div className="detail-grid detail-header">
          <DetailBox
            title="Status"
            status={<span className={`pill ${mcpStatusClass(detail)}`}>{mcpStatusLabel(detail)}</span>}
          >
            <p className="meta">{mcpScopeLabel(detail)}</p>
            {activeIn.length > 0 ? (
              <p className="description">
                Active in {activeIn.length} project{activeIn.length === 1 ? '' : 's'}
              </p>
            ) : null}
          </DetailBox>
        <DetailBox title="Type">
          <p>{detail.type || 'stdio'}</p>
          <p className="meta">{detail.url ? 'Remote MCP endpoint' : 'Command-based MCP server'}</p>
        </DetailBox>
      </div>

      <div className="detail-grid detail-metadata">
        <DetailBox title="Defined In">
          <p>{format(definedIn.length)} location(s)</p>
          <p className="meta">{definedIn.map((item) => item.label).join(', ') || 'none'}</p>
        </DetailBox>
        <DetailBox title="Active In">
          <p>{format(activeIn.length)} project(s)</p>
          <p className="meta">{activeIn.length ? 'Tracked project entries' : 'No project activation recorded'}</p>
        </DetailBox>
      </div>

      <section className="card panel">
        <SectionHeader
          title="Config"
          note="Masked MCP configuration."
          status={<span className="pill info">{detail.type || 'stdio'}</span>}
        />
        <pre>{JSON.stringify(config, null, 2)}</pre>
      </section>

      <div className="grid split">
        <section className="card panel">
          <SectionHeader
            title="Definition Locations"
            note="Click to view details"
            status={<span className="pill info">{format(definedIn.length)}</span>}
          />
          {definedIn.length ? (
            <ul className="clickable-list">
              {definedIn.map((item) => (
                <li key={item.path} onClick={() => openDefinitionDetail(item)}>
                  <div className="list-item">
                    <span className="kind">{item.label || item.key || 'unknown'}</span>
                    <span className="text">{item.path || '-'}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">No definition locations found</div>
          )}
        </section>
        <section className="card panel">
          <SectionHeader
            title="Active Projects"
            note="Click to view details"
            status={<span className={`pill ${mcpStatusClass(detail)}`}>{format(activeIn.length)}</span>}
          />
          {activeIn.length ? (
            <ul className="clickable-list">
              {activeIn.map((path) => (
                <li key={path} onClick={() => openProjectDetail(path)}>
                  <div className="list-item">
                    <span className="kind">{path === detail.current_project_path ? 'Current project' : 'Project'}</span>
                    <span className="text">{path}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">This MCP is not active in any tracked project</div>
          )}
        </section>
      </div>
      </div>
    </>
  );
}
