import { usePlugins, useTogglePlugin } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { FilterBar } from '../components/ui/FilterBar';
import { ListCard } from '../components/ui/ListCard';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { SectionHeader } from '../components/ui/SectionHeader';
import { list } from '../utils/format';
import { toast } from '../components/Toast';
import type { Plugin } from '../api/types';

export function Plugins() {
  const { data: plugins = [], isLoading } = usePlugins();
  const { filters, setFilter, selectedPlugin, setSelectedPlugin } = useAppStore();
  const togglePlugin = useTogglePlugin();

  if (selectedPlugin) {
    const plugin = list<Plugin>(plugins).find((p) => p.plugin === selectedPlugin);
    if (plugin) {
      return (
        <PluginDetail
          plugin={plugin}
          onToggle={async (checked) => {
            try {
              const result = await togglePlugin.mutateAsync({ plugin: plugin.plugin, checked });
              toast((result as { message?: string }).message || 'Plugin updated');
            } catch (e) {
              toast(String(e));
            }
          }}
        />
      );
    }
  }

  const q = filters.plugins.toLowerCase();
  const status = filters.pluginStatus;
  const rows = list<Plugin>(plugins).filter((p) => {
    const enabled = p.enabled !== false;
    const hay = `${p.plugin} ${p.name} ${p.marketplace}`.toLowerCase();
    const matchText = hay.includes(q);
    const matchStatus =
      status === 'all' ||
      (status === 'active' && enabled) ||
      (status === 'disabled' && !enabled);
    return matchText && matchStatus;
  });

  return (
    <>
      <FilterBar
        value={filters.plugins}
        placeholder="Search plugins"
        onChange={(val) => setFilter('plugins', val)}
        chips={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'disabled', label: 'Disabled' },
        ]}
        activeChip={filters.pluginStatus}
        onChipChange={(val) => setFilter('pluginStatus', val)}
      />
      <div className="grid cards">
        {isLoading && rows.length === 0 ? (
          <LoadingState variant="cards" rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState message="No plugins found" />
        ) : (
          rows.map((p) => (
            <ListCard
              key={p.plugin}
              title={p.name || p.plugin}
              onClick={() => setSelectedPlugin(p.plugin)}
              ariaLabel={`Open plugin detail for ${p.name || p.plugin}`}
              action={(
                <label className="switch" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    defaultChecked={p.enabled !== false}
                    onChange={async (e) => {
                      try {
                        const result = await togglePlugin.mutateAsync({ plugin: p.plugin, checked: e.target.checked });
                        toast((result as { message?: string }).message || 'Plugin updated');
                      } catch (err) {
                        toast(String(err));
                      }
                    }}
                  />
                  <span className="slider" />
                </label>
              )}
              chips={(
                <div className="chips">
                  <span className={`pill ${p.enabled !== false ? 'ok' : 'bad'}`}>
                    {p.enabled !== false ? 'enabled' : 'disabled'}
                  </span>
                  <span className="pill info">{p.scope || 'scope'}</span>
                  {p.blocklisted && <span className="pill bad">blocklisted</span>}
                </div>
              )}
              meta={(
                <>
                  <div>{p.plugin || ''}</div>
                  <div>version {p.version || 'unknown'} · {p.marketplace || 'marketplace unknown'}</div>
                </>
              )}
            />
          ))
        )}
      </div>
    </>
  );
}

function PluginDetail({ plugin, onToggle }: { plugin: Plugin; onToggle: (checked: boolean) => void }) {
  const enabled = plugin.enabled !== false;

  return (
    <div className="skill-detail">

      <div className="skill-detail-header">
        <div className="skill-detail-title-area">
          <div className="skill-detail-name-row">
            <h1 className="skill-detail-name">{plugin.name || plugin.plugin}</h1>
            <span className={`pill ${enabled ? 'ok' : 'bad'}`}>{enabled ? 'enabled' : 'disabled'}</span>
            {plugin.blocklisted && <span className="pill bad">blocklisted</span>}
          </div>
          {plugin.plugin !== plugin.name && plugin.plugin && (
            <p className="skill-detail-desc">{plugin.plugin}</p>
          )}
          {plugin.description && (
            <p className="skill-detail-desc plugin-description">{plugin.description}</p>
          )}
        </div>
        <label className="switch" title={enabled ? 'Disable plugin' : 'Enable plugin'}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
          />
          <span className="slider" />
        </label>
      </div>

      <section className="card panel">
        <SectionHeader title="Identity" />
        <dl className="plugin-detail-dl">
          <div>
            <dt>Plugin ID</dt>
            <dd><code className="meta">{plugin.plugin}</code></dd>
          </div>
          {plugin.name && plugin.name !== plugin.plugin && (
            <div>
              <dt>Display name</dt>
              <dd>{plugin.name}</dd>
            </div>
          )}
          <div>
            <dt>Scope</dt>
            <dd><code className="meta">{plugin.scope || 'unknown'}</code></dd>
          </div>
          <div>
            <dt>Version</dt>
            <dd><code className="meta">{plugin.version || 'unknown'}</code></dd>
          </div>
          <div>
            <dt>Marketplace</dt>
            <dd><code className="meta">{plugin.marketplace || 'unknown'}</code></dd>
          </div>
          <div>
            <dt>Blocklisted</dt>
            <dd><span className={`pill ${plugin.blocklisted ? 'bad' : 'ok'}`}>{plugin.blocklisted ? 'yes' : 'no'}</span></dd>
          </div>
          {plugin.project_paths && plugin.project_paths.length > 0 && (
            <div>
              <dt>Also in projects</dt>
              <dd>
                <div className="project-paths">
                  {plugin.project_paths.map((path) => (
                    <div key={path} className="project-path-item">{path}</div>
                  ))}
                </div>
              </dd>
            </div>
          )}
        </dl>
      </section>

      {(plugin.author || plugin.repository || plugin.homepage || plugin.license) && (
        <section className="card panel">
          <SectionHeader title="About" />
          <dl className="plugin-detail-dl">
            {plugin.author && (
              <div>
                <dt>Author</dt>
                <dd>
                  {plugin.author.url ? (
                    <a href={plugin.author.url} target="_blank" rel="noopener noreferrer" className="link">
                      {plugin.author.name}
                    </a>
                  ) : (
                    plugin.author.name
                  )}
                  {plugin.author.email && <div className="meta">{plugin.author.email}</div>}
                </dd>
              </div>
            )}
            {plugin.repository && (
              <div>
                <dt>Repository</dt>
                <dd>
                  <a href={plugin.repository} target="_blank" rel="noopener noreferrer" className="link">
                    {plugin.repository}
                  </a>
                </dd>
              </div>
            )}
            {plugin.homepage && plugin.homepage !== plugin.repository && (
              <div>
                <dt>Homepage</dt>
                <dd>
                  <a href={plugin.homepage} target="_blank" rel="noopener noreferrer" className="link">
                    {plugin.homepage}
                  </a>
                </dd>
              </div>
            )}
            {plugin.license && (
              <div>
                <dt>License</dt>
                <dd><code className="meta">{plugin.license}</code></dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {plugin.keywords && plugin.keywords.length > 0 && (
        <section className="card panel">
          <SectionHeader title="Keywords" />
          <div className="chips">
            {plugin.keywords.map((keyword) => (
              <span key={keyword} className="pill info">{keyword}</span>
            ))}
          </div>
        </section>
      )}

      {(plugin.install_path || plugin.git_commit_sha || plugin.installed_at || plugin.last_updated) && (
        <section className="card panel">
          <SectionHeader title="Installation Details" />
          <dl className="plugin-detail-dl">
            {plugin.installed_at && (
              <div>
                <dt>Installed</dt>
                <dd><code className="meta">{new Date(plugin.installed_at).toLocaleString()}</code></dd>
              </div>
            )}
            {plugin.last_updated && (
              <div>
                <dt>Last Updated</dt>
                <dd><code className="meta">{new Date(plugin.last_updated).toLocaleString()}</code></dd>
              </div>
            )}
            {plugin.git_commit_sha && (
              <div>
                <dt>Git Commit</dt>
                <dd>
                  {plugin.repository ? (
                    <a href={`${plugin.repository}/commit/${plugin.git_commit_sha}`} target="_blank" rel="noopener noreferrer" className="link">
                      <code className="meta">{plugin.git_commit_sha.substring(0, 12)}</code>
                    </a>
                  ) : (
                    <code className="meta">{plugin.git_commit_sha.substring(0, 12)}</code>
                  )}
                </dd>
              </div>
            )}
            {plugin.install_path && (
              <div>
                <dt>Install Path</dt>
                <dd><code className="meta meta-wrap">{plugin.install_path}</code></dd>
              </div>
            )}
          </dl>
        </section>
      )}

    </div>
  );
}
