import { useAudit } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { AuditToolbar } from '../components/Toolbar';
import { Bar } from '../components/Bar';
import { MetricCard } from '../components/ui/MetricCard';
import { DetailBox } from '../components/ui/DetailBox';
import { DefinitionList } from '../components/ui/DefinitionList';
import { TableWrapper } from '../components/ui/TableWrapper';
import { LoadingState } from '../components/ui/LoadingState';
import { list, obj, format } from '../utils/format';
import type { AuditRow, AuditData } from '../api/types';

function auditClass(value: string) {
  if (['healthy', 'low'].includes(value)) return 'ok';
  if (['warning', 'medium'].includes(value)) return 'warn';
  if (['critical', 'high'].includes(value)) return 'bad';
  return 'info';
}

export function Audit() {
  const { data: audit = {} as ReturnType<typeof useAudit>['data'], isLoading } = useAudit();
  const { filters, openModal } = useAppStore();

  const auditData = (audit as AuditData) || ({} as AuditData);
  const summary = auditData.summary || {};
  const rows = list<AuditRow>(auditData.rows);
  const q = filters.audit.toLowerCase();

  const filtered = rows.filter((row) => {
    const hay = `${row.name} ${row.category} ${row.health} ${row.risk} ${row.recommendation} ${list<string>(row.issues).join(' ')}`.toLowerCase();
    return (
      hay.includes(q) &&
      (filters.auditHealth === 'all' || row.health === filters.auditHealth) &&
      (filters.auditRisk === 'all' || row.risk === filters.auditRisk)
    );
  });

  const total = summary.total || rows.length;
  const kpis: [string, number][] = [
    ['Total', total],
    ['Healthy', summary.healthy || 0],
    ['Warnings', summary.warning || 0],
    ['Critical', summary.critical || 0],
    ['High risk', summary.high_risk || 0],
    ['Used', summary.used || 0],
  ];

  const openDetail = (row: AuditRow) => {
    openModal(row.name, <AuditDetail row={row} />);
  };

  const openHelp = () => {
    const metaRows: [string, string][] = [
      ['usage_source', auditData.usage_source || 'history.jsonl'],
      ['generated_at', auditData.generated_at || ''],
      ['total_rows', String(rows.length)],
    ];
    openModal('Skills Audit Help', <AuditHelp metaRows={metaRows} />);
  };

  return (
    <div className="audit-layout">
      {isLoading ? (
        <>
          <LoadingState variant="metrics" rows={1} cols={6} density="dense" />
          <div className="grid audit-insights" style={{ marginTop: 14 }}>
            <LoadingState variant="panel" density="dense" />
            <LoadingState variant="panel" density="dense" />
            <LoadingState variant="panel" density="dense" />
          </div>
          <div style={{ marginTop: 14 }}>
            <LoadingState
              variant="table"
              rows={6}
              cols={6}
              label="Audit rows"
              density="dense"
              action={(
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className="loading-pill" />
                  <span className="loading-pill" />
                </div>
              )}
            />
          </div>
        </>
      ) : (
        <>
          <div className="grid audit-kpis">
            {kpis.map(([label, value]) => (
              <MetricCard key={label} label={label} value={format(value)} />
            ))}
          </div>

          <div className="grid audit-insights">
            <section className="card panel">
              <h2>Health</h2>
              <div className="bars">
                <Bar label="Healthy" value={summary.healthy || 0} max={total} tone="ok" formatFn={format} />
                <Bar label="Warning" value={summary.warning || 0} max={total} tone="warn" formatFn={format} />
                <Bar label="Critical" value={summary.critical || 0} max={total} tone="bad" formatFn={format} />
              </div>
            </section>
            <section className="card panel">
              <h2>Risk</h2>
              <div className="bars">
                {Object.entries(obj<Record<string, number>>(auditData.risk_counts)).map(([label, value]) => (
                  <Bar key={label} label={label} value={value} max={total} tone={auditClass(label)} formatFn={format} />
                ))}
              </div>
            </section>
            <section className="card panel">
              <h2>Usage</h2>
              <div className="bars">
                <Bar label="Used skills" value={summary.used || 0} max={total} tone="ok" formatFn={format} />
                <Bar label="Unused active" value={summary.unused_active || 0} max={total} tone="warn" formatFn={format} />
                <Bar label="Disabled used" value={summary.disabled_used || 0} max={total} tone="bad" formatFn={format} />
              </div>
            </section>
          </div>

          <div className="grid audit-insights">
            <section className="card panel">
              <h2>Top Issues</h2>
              <div className="issue-list">
                {Object.entries(obj<Record<string, number>>(auditData.issue_counts)).slice(0, 8).length === 0 ? (
                  <div className="empty">No issues found</div>
                ) : (
                  Object.entries(obj<Record<string, number>>(auditData.issue_counts)).slice(0, 8).map(([issue, count]) => (
                    <div key={issue} className="issue-row">
                      <div className="row">
                        <strong>{issue}</strong>
                        <span className="pill warn">{format(count)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
            <section className="card panel">
              <h2>Duplicate Candidates</h2>
              <div className="issue-list">
                {list<{ group: string; count: number; skills: string[] }>(auditData.duplicates).slice(0, 8).length === 0 ? (
                  <div className="empty">No duplicate groups</div>
                ) : (
                  list<{ group: string; count: number; skills: string[] }>(auditData.duplicates).slice(0, 8).map((item) => (
                    <div key={item.group} className="duplicate-row">
                      <div className="row">
                        <strong>{item.group}</strong>
                        <span className="pill info">{format(item.count)}</span>
                      </div>
                      <p className="meta">{list(item.skills).join(', ')}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
            <section className="card panel">
              <h2>Top Used</h2>
              <div className="issue-list">
                {list<{ name: string; usage_count: number; last_used?: string }>(auditData.top_used).filter((r) => r.usage_count > 0).slice(0, 8).length === 0 ? (
                  <div className="empty">No usage found</div>
                ) : (
                  list<{ name: string; usage_count: number; last_used?: string }>(auditData.top_used).filter((r) => r.usage_count > 0).slice(0, 8).map((row) => (
                    <div key={row.name} className="issue-row">
                      <div className="row">
                        <strong>{row.name}</strong>
                        <span className="pill ok">{format(row.usage_count)}</span>
                      </div>
                      <p className="meta">{row.last_used || 'no date'}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <section className="card panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <AuditToolbar />
              <button className="btn" onClick={openHelp} style={{ marginLeft: 10 }}>Help</button>
            </div>
            <TableWrapper>
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>Skill</th><th>Health</th><th>Risk</th><th>Usage</th><th>Issues</th><th>Recommendation</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.name} onClick={() => openDetail(row)}>
                      <td>
                        <strong>{row.name}</strong>
                        <div className="meta">{row.category} · {row.status}</div>
                      </td>
                      <td>
                        <span className={`score ${auditClass(row.health)}`}>{format(row.score)}</span>
                        <div className="meta">{row.health}</div>
                      </td>
                      <td><span className={`pill ${auditClass(row.risk)}`}>{row.risk}</span></td>
                      <td>
                        {format(row.usage_count)}
                        <div className="meta">{row.last_used || 'never'}</div>
                      </td>
                      <td>
                        {list<string>(row.issues).slice(0, 3).length === 0
                          ? <span className="pill ok">none</span>
                          : list<string>(row.issues).slice(0, 3).map((issue) => (
                              <span key={issue} className="pill warn">{issue}</span>
                            ))}
                      </td>
                      <td>{row.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrapper>
          </section>
        </>
      )}
    </div>
  );
}

function AuditDetail({ row }: { row: AuditRow }) {
  return (
    <>
      <div className="detail-grid">
        <DetailBox title="Status">
          <p>{row.status} · {row.category}</p>
          <p className="meta">{row.path}</p>
        </DetailBox>
        <DetailBox title="Health">
          <p><span className={`score ${auditClass(row.health)}`}>{format(row.score)}</span> {row.health}</p>
          <p className="meta">Score dihitung dari metadata, referensi, risk, dan usage.</p>
        </DetailBox>
        <DetailBox title="Risk">
          <p><span className={`pill ${auditClass(row.risk)}`}>{row.risk}</span></p>
          <p className="meta">{list(row.risk_reasons).join(', ') || 'No risk reasons'}</p>
        </DetailBox>
        <DetailBox title="Usage">
          <p>{format(row.usage_count)} hits</p>
          <DefinitionList items={[
            { label: 'first_used', value: row.first_used || 'never' },
            { label: 'last_used', value: row.last_used || 'never' },
            { label: 'sources', value: list(row.usage_sources).join(', ') || 'none' },
          ]} />
        </DetailBox>
        <DetailBox title="Structure">
          <p className="meta">{format(row.file_count)} files · {format(row.script_count)} scripts</p>
          <div className="chips">
            <span className={`pill ${row.has_frontmatter ? 'ok' : 'bad'}`}>frontmatter</span>
            <span className={`pill ${row.has_description ? 'ok' : 'bad'}`}>description</span>
            <span className={`pill ${row.has_tags ? 'ok' : 'warn'}`}>tags</span>
            <span className={`pill ${row.has_scripts ? 'info' : 'warn'}`}>scripts</span>
            <span className={`pill ${row.has_references ? 'info' : 'warn'}`}>references</span>
            <span className={`pill ${row.has_agents ? 'info' : 'warn'}`}>agents</span>
          </div>
        </DetailBox>
        <DetailBox title="Recommendation">
          <p>{row.recommendation}</p>
          <p className="meta">Dipilih dari kombinasi status, health, risk, dan usage_count.</p>
        </DetailBox>
      </div>
      <DetailBox title="Issues">
        <p>{list<string>(row.issues).length === 0 ? <span className="pill ok">none</span> : list<string>(row.issues).map((i) => <span key={i} className="pill warn">{i}</span>)}</p>
      </DetailBox>
      <div style={{ height: 12 }} />
      <DetailBox title="References">
        <DefinitionList
          items={[
            { label: 'references', value: list(row.references).join('\n') || 'none' },
            { label: 'broken_refs', value: list(row.broken_refs).join('\n') || 'none' },
            { label: 'empty_files', value: list(row.empty_files).join('\n') || 'none' },
          ]}
        />
      </DetailBox>
    </>
  );
}

function AuditHelp({ metaRows }: { metaRows: [string, string][] }) {
  const scoreRows: [string, string][] = [
    ['health', 'Status hasil skor: healthy jika score >= 82 dan risk bukan critical; warning jika score >= 58; critical jika di bawah itu.'],
    ['score', 'Nilai awal 100. Penalti: missing SKILL.md -35, missing frontmatter -20, missing description -20, short description -8, missing tags -5, broken references sampai -20, high risk -10, critical risk -18, unused active -8.'],
    ['issues', 'Daftar penalti yang aktif untuk skill tersebut.'],
    ['recommendation', 'Keep active, Review risk, Disable candidate, Promote candidate, atau Fix metadata.'],
  ];
  const riskRows: [string, string][] = [
    ['low', 'Tidak ada pola risiko yang cocok.'],
    ['medium', 'Mencocokkan indikasi git mutation, docker/portainer, psql/postgres, curl/WebFetch, atau Bash().'],
    ['high', 'Mencocokkan sudo, password/token handling, pg_terminate_backend, atau shutil.rmtree.'],
    ['critical', 'Mencocokkan rm -rf, DROP DATABASE, git reset --hard, atau kill -9.'],
  ];

  return (
    <div className="audit-helper audit-help-doc">
      <div className="audit-helper-head">
        <div>
          <h2>Audit Helper</h2>
          <p className="meta">Dokumentasi ringkas untuk memahami cara membaca metrik, parameter, dan aturan penilaian di menu Skills Audit.</p>
        </div>
        <div className="chips">
          {metaRows.map(([key, value]) => (
            <span key={key} className="pill info">{key}: {value}</span>
          ))}
        </div>
      </div>
      <div className="audit-helper-grid">
        <div className="audit-helper-box">
          <h3>Health & Score</h3>
          <DefinitionList items={scoreRows.map(([label, value]) => ({ label, value }))} />
        </div>
        <div className="audit-helper-box">
          <h3>Risk</h3>
          <DefinitionList items={riskRows.map(([label, value]) => ({ label, value }))} />
        </div>
      </div>
    </div>
  );
}
