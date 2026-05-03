import { useAppStore, type Section } from '../stores/app';
import { useSkills, usePlugins, useAgents, useCommands, useMemory, useMcpData, useRefetchAll, useRefreshSessionTokens, useAccount } from '../hooks/queries';
import { PageHeader } from './PageHeader';
import { list, obj } from '../utils/format';
import { useState, useEffect } from 'react';
import type { Skill, Memory, MemoryProject, McpData } from '../api/types';

type NavItem = { key: string; icon: string; label: string; subitem?: boolean };
type NavSection = { title: string; items: NavItem[] };
const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Monitor',
    items: [
      { key: 'overview', icon: 'i-activity', label: 'Overview' },
      { key: 'tokens', icon: 'i-bar-chart', label: 'Token Audit' },
      { key: 'skills', icon: 'i-box', label: 'Skills' },
      { key: 'audit', icon: 'i-activity', label: 'Audit', subitem: true },
    ],
  },
  {
    title: 'Manage',
    items: [
      { key: 'plugins', icon: 'i-plug', label: 'Plugins' },
      { key: 'account', icon: 'i-id-card', label: 'Account' },
      { key: 'mcp', icon: 'i-server', label: 'MCP' },
      { key: 'agents', icon: 'i-user', label: 'Agents' },
      { key: 'commands', icon: 'i-terminal', label: 'Commands' },
      { key: 'memory', icon: 'i-book-open', label: 'Memory' },
      { key: 'config', icon: 'i-sliders', label: 'Config' },
    ],
  },
];

export function Nav() {
  const { section, setSection } = useAppStore();

  const { data: skills } = useSkills();
  const { data: plugins } = usePlugins();
  const { data: agents } = useAgents();
  const { data: commands } = useCommands();
  const { data: memory } = useMemory();
  const { data: mcpData } = useMcpData();
  useAccount();

  const counts: Record<string, number> = {
    skills: list<Skill>(skills).filter((s) => s.status === 'active').length,
    plugins: list(plugins).length,
    agents: list(agents).length,
    commands: list(commands).length,
    memory: list<MemoryProject>((obj(memory) as Memory).projects).filter((p) => p.has_index).length,
    mcp: Object.keys((obj(mcpData) as McpData).servers || {}).length,
  };

  return (
    <aside className="rail">
      <div className="brand">
        <small>Claude local</small>
        <strong>Control Surface</strong>
      </div>
      <nav className="nav">
        {NAV_SECTIONS.map((group, index) => (
          <div key={group.title} className="nav-group">
            <div className="nav-section-title">{group.title}</div>
            {group.items.map((item) => (
              <button
                key={item.key}
                className={`${item.key === section ? 'active' : ''} ${item.subitem ? 'subitem' : ''}`}
                onClick={() => setSection(item.key as Section)}
              >
                <span className="nav-icon"><svg className="icon"><use href={`#${item.icon}`} /></svg></span>
                <span>{item.label}</span>
                {item.key !== 'audit' && counts[item.key] > 0 && (
                  <span className="count">{counts[item.key]}</span>
                )}
              </button>
            ))}
            {index < NAV_SECTIONS.length - 1 && <div className="nav-divider" />}
          </div>
        ))}
      </nav>
    </aside>
  );
}

const PAGE_TITLES: Record<string, [string, string]> = {
  overview: ['Overview', 'Runtime inventory and activity at a glance'],
  skills: ['Skills', 'Browse, inspect, enable, and disable local skills'],
  audit: ['Skills Audit', 'Health, risk, usage, metadata, duplicates, and references'],
  plugins: ['Plugins', 'Installed plugin state and marketplace metadata'],
  account: ['Claude Account', 'Logged-in account profile and subscription metadata'],
  config: ['Config', 'Settings, permissions, hooks, and feature flags'],
  mcp: ['MCP Registry', 'Server definitions, scope, and project activation'],
  agents: ['Agents', 'Local agent definitions and previews'],
  commands: ['Commands', 'Command files available in the Claude directory'],
  memory: ['Memory', 'Claude Code auto memory index, topic files, limits, and project details'],
  tokens: ['Token Audit', 'Per-model token breakdown, cache efficiency, and session history'],
};

export function SyncIndicator() {
  const { section, lastSync, selectedMcp, mcpDetailMeta, selectedSkill, setSelectedSkill, selectedPlugin, setSelectedPlugin, tokenDetailSession, tokenDetailMeta, setTokenDetailSession, setSelectedMcp } = useAppStore();
  const refetchAll = useRefetchAll();
  const refreshTokens = useRefreshSessionTokens();
  const [syncText, setSyncText] = useState('not synced');

  useEffect(() => {
    const timer = setInterval(() => {
      if (!lastSync) { setSyncText('not synced'); return; }
      const s = Math.max(0, Math.floor((Date.now() - lastSync.getTime()) / 1000));
      setSyncText(s < 5 ? 'synced now' : `synced ${s}s ago`);
    }, 1000);
    return () => clearInterval(timer);
  }, [lastSync]);

  const [title, subtitle] = PAGE_TITLES[section] || ['Overview', ''];
  const showMcpBack = section === 'mcp' && !!selectedMcp;
  const showSkillBack = section === 'skills' && !!selectedSkill;
  const showPluginBack = section === 'plugins' && !!selectedPlugin;
  const showTokenBack = section === 'tokens' && !!tokenDetailSession;
  const tokenSubtitle = tokenDetailSession && tokenDetailMeta
    ? `Session detail · ${tokenDetailMeta.project} · ${tokenDetailMeta.model} · ${tokenDetailMeta.sessionId.slice(0, 8)}…`
    : subtitle;
  const mcpTitle = selectedMcp ? selectedMcp : title;
  const mcpSubtitle = selectedMcp && mcpDetailMeta
    ? `MCP detail · ${mcpDetailMeta.name}`
    : subtitle;
  const skillTitle = selectedSkill ? selectedSkill : title;
  const skillSubtitle = selectedSkill ? `Skill detail · ${selectedSkill}` : subtitle;
  const pluginTitle = selectedPlugin ? selectedPlugin : title;
  const pluginSubtitle = selectedPlugin ? `Plugin detail · ${selectedPlugin}` : subtitle;

  return (
    <PageHeader
      title={showSkillBack ? skillTitle : showPluginBack ? pluginTitle : showMcpBack ? mcpTitle : title}
      subtitle={showTokenBack ? tokenSubtitle : showSkillBack ? skillSubtitle : showPluginBack ? pluginSubtitle : showMcpBack ? mcpSubtitle : subtitle}
      onBack={showTokenBack
        ? () => setTokenDetailSession(null)
        : showSkillBack
          ? () => setSelectedSkill(null)
          : showPluginBack
            ? () => setSelectedPlugin(null)
            : showMcpBack
              ? () => setSelectedMcp(null)
              : undefined}
      actions={(
        <div className="top-actions">
          <span className="live"><span className="dot" />live</span>
          <span>{syncText}</span>
          {section === 'tokens' && (
            <button
              className="btn topbar-refresh-cache"
              onClick={() => refreshTokens.mutate()}
              disabled={refreshTokens.isPending}
              title="Reload session tokens from master JSONL files"
              aria-busy={refreshTokens.isPending}
            >
              <svg className={`icon topbar-refresh-icon ${refreshTokens.isPending ? 'spinning' : ''}`}><use href="#i-refresh" /></svg>
              <span>{refreshTokens.isPending ? 'Refreshing cache…' : 'Refresh cache'}</span>
            </button>
          )}
          <button className="btn topbar-refresh-lite" onClick={refetchAll} title="Refresh data">
            <svg className="icon"><use href="#i-refresh" /></svg>
          </button>
        </div>
      )}
    />
  );
}
