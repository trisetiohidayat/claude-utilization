import { useOverview, useStats, useSkills, usePlugins, useMcpData, useMemory } from '../hooks/queries';
import { Bar } from '../components/Bar';
import { ModelChart } from '../components/Chart';
import { MetricCard } from '../components/ui/MetricCard';
import { LoadingState } from '../components/ui/LoadingState';
import { list, obj, format, modelUsageTotal, dailyActivityTotal } from '../utils/format';
import type { Skill, Plugin, DailyModelTokens } from '../api/types';

export function Overview() {
  const { data: overview = {}, isLoading: overviewLoading } = useOverview();
  const { data: stats = {} as ReturnType<typeof useStats>['data'], isLoading: statsLoading } = useStats();
  const { data: skills = [], isLoading: skillsLoading } = useSkills();
  const { data: plugins = [], isLoading: pluginsLoading } = usePlugins();
  const { data: mcpData, isLoading: mcpLoading } = useMcpData();
  const { data: memory, isLoading: memoryLoading } = useMemory();

  const s = obj(stats);
  const modelUsage = obj<Record<string, unknown>>(s.model_usage);
  const daily = list(s.daily_activity).slice(-10).reverse();
  const dailyModelTokens = list<DailyModelTokens>(s.daily_model_tokens);

  const kpis = [
    ['Active skills', (overview as Record<string, unknown>).active_skills ?? list<Skill>(skills).filter((s) => s.status === 'active').length],
    ['Disabled skills', (overview as Record<string, unknown>).disabled_skills ?? list<Skill>(skills).filter((s) => s.status === 'disabled').length],
    ['Plugins enabled', (overview as Record<string, unknown>).plugins_enabled ?? list<Plugin>(plugins).filter((p) => p.enabled !== false).length],
    ['MCP servers', (overview as Record<string, unknown>).mcp_servers ?? Object.keys(obj(mcpData).servers || {}).length],
    ['Memory dirs', list(obj(memory).projects).length],
    ['Sessions', (overview as Record<string, unknown>).total_sessions ?? s.total_sessions ?? 0],
    ['Messages', (overview as Record<string, unknown>).total_messages ?? s.total_messages ?? 0],
  ] as [string, number][];

  const models = Object.entries(modelUsage)
    .map(([name, usage]) => [name, modelUsageTotal(usage)] as [string, number])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const maxModel = Math.max(...models.map(([, v]) => v), 1);
  const maxDaily = Math.max(...daily.map((d) => dailyActivityTotal(d as Record<string, unknown>)), 1);
  const overviewLoadingState = overviewLoading || statsLoading || skillsLoading || pluginsLoading || mcpLoading || memoryLoading;

  if (overviewLoadingState && !models.length && !daily.length) {
    return (
      <>
        <LoadingState variant="metrics" rows={1} cols={7} />
        <div className="grid split" style={{ marginTop: 14 }}>
          <LoadingState variant="panel" />
          <LoadingState variant="panel" />
        </div>
        <div style={{ marginTop: 14 }}>
          <LoadingState variant="panel" />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="grid kpis">
        {kpis.map(([label, value]) => (
          <MetricCard key={label} label={label} value={format(value)} />
        ))}
      </div>

      <div className="grid split" style={{ marginTop: 14 }}>
        <section className="card panel">
          <h2>Model usage</h2>
          {models.length ? (
            <div className="bars">
              {models.map(([name, value]) => (
                <Bar key={name} label={name} value={value} max={maxModel} />
              ))}
            </div>
          ) : (
            <div className="empty">No model usage data</div>
          )}
        </section>
        <section className="card panel">
          <h2>Recent activity</h2>
          {daily.length ? (
            <div className="bars">
              {daily.map((d, i) => {
                const day = d as Record<string, unknown>;
                const value = dailyActivityTotal(day);
                const label = String(day.date || day.day || 'day');
                return <Bar key={i} label={label} value={value} max={maxDaily} />;
              })}
            </div>
          ) : (
            <div className="empty">No daily activity data</div>
          )}
        </section>
      </div>

      <ModelChart rawData={dailyModelTokens} />
    </>
  );
}
