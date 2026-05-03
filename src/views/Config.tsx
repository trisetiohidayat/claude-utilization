import { useSettings, useHooks } from '../hooks/queries';
import { list, obj, format } from '../utils/format';
import type { Settings } from '../api/types';
import { SectionHeader } from '../components/ui/SectionHeader';
import { PermissionList } from '../components/ui/PermissionList';
import { LoadingState } from '../components/ui/LoadingState';

function PermissionGroup({ label, items, helper }: { label: string; items: string[]; helper?: string }) {
  const rows = items.map((item) => {
    const text = String(item || '');
    const kind = text.includes('(') ? text.slice(0, text.indexOf('(')) : 'Rule';
    return { kind: kind || 'Rule', text };
  });

  return (
    <div className="permission-group">
      <SectionHeader
        title={label}
        status={<span className={`pill ${items.length ? 'info' : 'warn'}`}>{format(items.length)}</span>}
        className="permission-group-head"
      />
      <PermissionList
        rows={rows}
        empty={<div className="empty" style={{ minHeight: 60 }}>No {label.toLowerCase()} permissions</div>}
      />
      {helper && <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>{helper}</p>}
    </div>
  );
}

const SOURCE_HELP: Record<string, string> = {
  config: 'File konfigurasi utama untuk permissions, feature flags, plugin enablement, dan hooks.',
  mcp: 'Sumber definisi MCP global, legacy, dan project-local yang dibaca dashboard.',
  skills: 'Folder skill aktif, skill nonaktif, dan riwayat pemakaian untuk audit usage.',
  plugins: 'Metadata plugin terpasang, blocklist, dan status enablement plugin.',
  agents: 'Dokumen agent lokal yang ditampilkan di menu Agents.',
  commands: 'Dokumen command lokal yang ditampilkan di menu Commands.',
  stats: 'Ringkasan statistik sesi, model usage, dan aktivitas harian.',
  tokens: 'Cache token audit dan file session mentah per project.',
  memory: 'Auto memory Claude Code per project.',
};

export function Config() {
  const { data: settings = {} as ReturnType<typeof useSettings>['data'], isLoading: settingsLoading } = useSettings();
  const { data: hooks = {} as ReturnType<typeof useHooks>['data'], isLoading: hooksLoading } = useHooks();

  const s = (settings as Settings) || ({} as Settings);
  const global = s.global || {};
  const local = s.local || {};
  const paths = s.paths || {};
  const flags = obj<Record<string, unknown>>(global.feature_flags);
  const globalAllow = list<string>(global.permissions_allow);
  const localAllow = list<string>(local.permissions_allow);
  const enabledPlugins = obj<Record<string, unknown>>(global.enabled_plugins);
  const dashboardSources = obj<Record<string, string[]>>(paths.dashboard_sources);
  const hookGroups = Object.keys(obj(hooks));

  const summary: [string, number][] = [
    ['Global allow', globalAllow.length],
    ['Local allow', localAllow.length],
    ['Feature flags', Object.keys(flags).length],
    ['Enabled map', Object.keys(enabledPlugins).length],
  ];

  if ((settingsLoading || hooksLoading) && !Object.keys(s).length) {
    return (
      <div className="config-board">
        <LoadingState variant="metrics" rows={1} cols={4} />
        <LoadingState variant="detail" rows={2} className="config-loading-grid" />
        <LoadingState variant="detail" rows={2} className="config-loading-grid" />
      </div>
    );
  }

  return (
    <div className="config-board">
      <div className="grid config-summary">
        {summary.map(([label, value]) => (
          <article key={label} className="card mini-stat">
            <strong>{format(value)}</strong>
            <span>{label}</span>
          </article>
        ))}
      </div>

      <section className="card panel" style={{ marginTop: 14 }}>
        <SectionHeader
          title="Dashboard Sources"
          note="All files and folders read by this dashboard, grouped by area."
          status={<span className="pill info">paths</span>}
        />
        <div className="permission-columns">
          {Object.entries(SOURCE_HELP).map(([key, help]) => (
            <PermissionGroup key={key} label={key.charAt(0).toUpperCase() + key.slice(1)} items={list<string>(dashboardSources[key])} helper={help} />
          ))}
        </div>
      </section>

      <div className="config-grid">
        <section className="card panel">
          <SectionHeader
            title="Permissions"
            note={(
              <>
                Global and local allow rules.
                <br />
                Reads from {String(paths.global_settings || '')} and {String(paths.local_settings || '')}
              </>
            )}
            status={<span className="pill info">{String(global.default_mode || 'auto')}</span>}
          />
          <div className="permission-columns">
            <PermissionGroup label="Global allow" items={globalAllow} />
            <PermissionGroup label="Local allow" items={localAllow} />
          </div>
        </section>

        <div className="json-grid">
          <section className="card panel json-panel">
            <SectionHeader
              title="Feature Flags"
              note={`Source: ${String(paths.global_settings || '')}`}
              status={<span className={`pill ${Object.keys(flags).length ? 'ok' : 'warn'}`}>{Object.keys(flags).length || 'empty'}</span>}
            />
            {Object.keys(flags).length ? (
              <pre>{JSON.stringify(flags, null, 2)}</pre>
            ) : (
              <div className="empty">No feature flags</div>
            )}
          </section>

          <section className="card panel json-panel">
            <SectionHeader
              title="Hooks"
              note={`Source: ${String(paths.hooks || '')}`}
              status={<span className={`pill ${hookGroups.length ? 'ok' : 'warn'}`}>{hookGroups.length || 'empty'}</span>}
            />
            {Object.keys(obj(hooks)).length ? (
              <pre>{JSON.stringify(hooks, null, 2)}</pre>
            ) : (
              <div className="empty">No hooks configured</div>
            )}
          </section>

          <section className="card panel json-panel">
            <SectionHeader
              title="Plugin Enablement"
              note="Raw enabled plugin map."
              status={<span className="pill info">{Object.keys(enabledPlugins).length}</span>}
            />
            <pre>{JSON.stringify(enabledPlugins, null, 2)}</pre>
          </section>
        </div>
      </div>
    </div>
  );
}
