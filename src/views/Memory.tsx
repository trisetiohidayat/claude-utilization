import { useMemory } from '../hooks/queries';
import { useAppStore } from '../stores/app';
import { Toolbar } from '../components/Toolbar';
import { MetricCard } from '../components/ui/MetricCard';
import { LoadingState } from '../components/ui/LoadingState';
import { SectionHeader } from '../components/ui/SectionHeader';
import { PermissionList } from '../components/ui/PermissionList';
import { DetailBox } from '../components/ui/DetailBox';
import { list, obj, format, formatBytes, shortProject, shortDate } from '../utils/format';
import { fetchMemoryDetail } from '../api/endpoints';
import { toast } from '../components/Toast';
import type { MemoryProject } from '../api/types';

function memoryStatusClass(status: string) {
  if (status === 'ready') return 'ok';
  if (status === 'large' || status === 'missing-index') return 'warn';
  if (status === 'empty') return 'bad';
  return 'info';
}

function memoryStatusLabel(status: string) {
  const labels: Record<string, string> = {
    ready: 'ready',
    large: 'large index',
    'missing-index': 'missing index',
    empty: 'empty index',
  };
  return labels[status] || status || 'unknown';
}

function memoryAccent(status: string) {
  if (status === 'ready') return 'var(--green)';
  if (status === 'large' || status === 'missing-index') return 'var(--amber)';
  if (status === 'empty') return 'var(--red)';
  return 'var(--cyan)';
}

export function Memory() {
  const { data: memory, isLoading } = useMemory();
  const { filters, openModal } = useAppStore();

  const mem = obj(memory);
  const summary = obj(mem.summary);
  const projects = list<MemoryProject>(mem.projects);
  const q = filters.memory.toLowerCase();

  const rows = projects.filter((p) =>
    `${p.slug} ${p.project_path} ${p.status} ${list<{ name: string }>(p.topic_files).map((f) => f.name).join(' ')}`.toLowerCase().includes(q)
  );

  const kpis: [string, string | number][] = [
    ['Projects', Number(summary.projects) || projects.length],
    ['With index', Number(summary.with_index) || 0],
    ['Topic files', Number(summary.topic_files) || 0],
    ['Large index', Number(summary.over_startup_limit) || 0],
    ['Empty index', Number(summary.empty_index) || 0],
    ['Total size', formatBytes(Number(summary.total_bytes) || 0)],
  ];

  const current = projects.find((p) => p.slug === mem.current_project_slug);
  const startupLimit = obj(mem.startup_limit);
  const lineLimit = Number(startupLimit.lines || 200);
  const byteLimit = Number(startupLimit.bytes || 25600);

  const openMemoryDetail = async (slug: string) => {
    try {
      const detail = await fetchMemoryDetail(slug);
      openModal(
        `Memory / ${shortProject(detail.project_path || detail.slug)}`,
        <MemoryDetail detail={detail} />
      );
    } catch (e) {
      toast(String(e));
    }
  };

  return (
    <>
      <div className="memory-hero">
        <SectionHeader
          title="Auto memory map"
          note={(
            <>
              Claude Code stores learned project notes in{' '}
              <code>~/.claude/projects/&lt;project&gt;/memory/</code>.{' '}
              <code>MEMORY.md</code> is the concise index loaded at session start.
            </>
          )}
          status={<span className={`pill ${mem.enabled ? 'ok' : 'bad'}`}>{mem.enabled ? 'enabled' : 'disabled'}</span>}
        />
        <div className="grid kpis" style={{ marginTop: 14 }}>
          {kpis.map(([label, value]) => (
            <MetricCard key={label} label={label} value={String(value)} />
          ))}
        </div>
      </div>

      <div className="grid split" style={{ marginTop: 14 }}>
        <section className="card panel">
          <SectionHeader title="Startup rules" />
          <PermissionList
            rows={[
              {
                kind: 'Loaded every session',
                text: <>Only first {format(lineLimit)} lines or {formatBytes(byteLimit)} of <code>MEMORY.md</code>, whichever comes first.</>,
              },
              {
                kind: 'Topic files',
                text: <>Files such as <code>debugging.md</code> or <code>patterns.md</code> are read on demand, not loaded automatically at startup.</>,
              },
              {
                kind: 'Security',
                text: 'Potential token/password-like values are masked in this dashboard. Keep secrets out of memory files.',
              },
            ]}
          />
        </section>
        <section className="card panel">
          <SectionHeader title="Current project" />
          <MemoryCurrentCard memory={mem} current={current} lineLimit={lineLimit} />
        </section>
      </div>

      <Toolbar filterKey="memory" placeholder="Search memory projects" />
      {isLoading && rows.length === 0 ? (
        <LoadingState variant="cards" rows={6} className="memory-loading" />
      ) : (
        <div className="memory-matrix">
          {rows.length === 0 ? (
            <div className="empty">No memory projects found</div>
          ) : (
            rows.map((p) => (
              <MemoryCard
                key={p.slug}
                project={p}
                lineLimit={lineLimit}
                byteLimit={byteLimit}
                onOpen={openMemoryDetail}
              />
            ))
          )}
        </div>
      )}
    </>
  );
}

function MemoryCard({ project, lineLimit, byteLimit, onOpen }: {
  project: MemoryProject;
  lineLimit: number;
  byteLimit: number;
  onOpen: (slug: string) => void;
}) {
  const index = obj(project.index);
  const accent = memoryAccent(project.status);
  const linePct = Math.min(100, Math.round((Number(project.startup_lines || 0) / Math.max(lineLimit, 1)) * 100));
  const bytePct = Math.min(100, Math.round((Number(project.startup_bytes || 0) / Math.max(byteLimit, 1)) * 100));
  const preview = (index as { preview?: string }).preview || '';
  const projectName = shortProject(project.project_path || project.slug);

  return (
    <article
      className="card memory-card"
      role="button"
      tabIndex={0}
      style={{ '--memory-accent': accent } as React.CSSProperties}
      onClick={() => onOpen(project.slug)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(project.slug);
        }
      }}
    >
      <div className="memory-card-main">
        <div className="memory-card-title">
          <strong title={project.project_path}>{projectName}</strong>
          <span className={`pill ${memoryStatusClass(project.status)}`}>{memoryStatusLabel(project.status)}</span>
        </div>
        <div className="memory-path"><span className="memory-path-label">project</span><span>{project.project_path || project.slug}</span></div>
        <div className="memory-path"><span className="memory-path-label">memory</span><span>{project.memory_dir || ''}</span></div>
        <div className="chips">
          <span className="pill info">{format(project.file_count || 0)} files</span>
          <span className="pill info">{format(project.topic_count || 0)} topics</span>
          <span className="pill violet">{formatBytes(project.total_bytes || 0)}</span>
          {project.latest_modified && <span className="pill info">{shortDate(project.latest_modified)}</span>}
          {project.over_startup_limit && <span className="pill warn">startup limit</span>}
          {list(project.secret_hits).length > 0 && <span className="pill bad">masked secrets</span>}
        </div>
        <div className="memory-meter">
          <div className="memory-meter-head">
            <span>Startup index lines</span>
            <strong>{format(project.startup_lines || 0)} / {format(lineLimit)}</strong>
          </div>
          <div className="memory-meter-track">
            <div className="memory-meter-fill" style={{ '--w': `${linePct}%` } as React.CSSProperties} />
          </div>
        </div>
        <div className="memory-meter">
          <div className="memory-meter-head">
            <span>Startup index bytes</span>
            <strong>{formatBytes(project.startup_bytes || 0)} / {formatBytes(byteLimit)}</strong>
          </div>
          <div className="memory-meter-track">
            <div className="memory-meter-fill" style={{ '--w': `${bytePct}%` } as React.CSSProperties} />
          </div>
        </div>
      </div>
      <div className="memory-card-side">
        {project.has_index ? (
          <div className="memory-preview">{preview || 'MEMORY.md exists, but no preview is available.'}</div>
        ) : (
          <div className="memory-empty-note">
            <strong>MEMORY.md belum ada</strong>
            <span>Folder memory sudah ada, tetapi index belum dibuat.</span>
          </div>
        )}
        {list<{ name: string }>(project.topic_files).length > 0 ? (
          <div className="chips">
            {list<{ name: string }>(project.topic_files).slice(0, 4).map((file) => (
              <span key={file.name} className="pill info">{file.name}</span>
            ))}
          </div>
        ) : (
          <p className="meta">No topic files yet.</p>
        )}
      </div>
    </article>
  );
}

function MemoryCurrentCard({ memory, current, lineLimit }: {
  memory: ReturnType<typeof obj>;
  current: MemoryProject | undefined;
  lineLimit: number;
}) {
  const status = current ? current.status : 'missing-index';
  const accent = memoryAccent(status);
  const projectPath = (memory as Record<string, unknown>).current_project_path as string || obj(current).project_path as string || '';
  const memoryDir = (memory as Record<string, unknown>).current_project_memory_dir as string || obj(current).memory_dir as string || '';
  const title = shortProject(projectPath || obj(current).slug as string || 'current project');
  const lineText = current
    ? `${format(current.startup_lines || 0)} / ${format(lineLimit)} startup lines`
    : `0 / ${format(lineLimit)} startup lines`;

  return (
    <div className="memory-current" style={{ '--memory-current-accent': accent } as React.CSSProperties}>
      <div className="memory-current-head">
        <div className="memory-current-title">
          <strong>{title}</strong>
          <span>active workspace</span>
        </div>
        <span className={`pill ${memoryStatusClass(status)}`}>{memoryStatusLabel(status)}</span>
      </div>
      <div className="memory-current-paths">
        <div className="memory-current-path">
          <span>project path</span>
          <code>{projectPath || 'unknown'}</code>
        </div>
        <div className="memory-current-path">
          <span>auto memory folder</span>
          <code>{memoryDir || 'unknown'}</code>
        </div>
      </div>
      <div className="chips">
        <span className="pill info">{format(obj(current).topic_count as number || 0)} topics</span>
        <span className={`pill ${obj(current).over_startup_limit ? 'warn' : 'ok'}`}>{lineText}</span>
        <span className="pill violet">{formatBytes(obj(current).total_bytes as number || 0)}</span>
      </div>
      {(!current || !current.has_index) && (
        <div className="memory-current-note">
          Folder auto memory untuk project ini sudah ada, tetapi <code>MEMORY.md</code> belum dibuat.
        </div>
      )}
    </div>
  );
}

function MemoryDetail({ detail }: {
  detail: Awaited<ReturnType<typeof fetchMemoryDetail>>;
}) {
  const startupLimit = obj(detail.startup_limit);
  const files = list<{ name: string; size_bytes?: number; lines?: number; modified?: string; content?: string }>(detail.files);
  return (
    <>
      <div className="detail-grid">
        <DetailBox title="Project">
          <p>{shortProject(detail.project_path || detail.slug)}</p>
          <p className="meta">{detail.project_path || ''}</p>
        </DetailBox>
        <DetailBox title="Memory Dir">
          <p className="meta">{detail.memory_dir || ''}</p>
        </DetailBox>
        <DetailBox title="Files">
          <p>{format(files.length)} markdown file(s)</p>
        </DetailBox>
        <DetailBox title="Startup Limit">
          <p className="meta">{format(startupLimit.lines || 200)} lines · {formatBytes(startupLimit.bytes || 25600)}</p>
        </DetailBox>
      </div>
      <div className="memory-file-list">
        {files.length === 0 ? (
          <div className="empty">No markdown files found</div>
        ) : (
          files.map((file) => (
            <section key={file.name} className="memory-file">
              <div className="memory-file-head">
                <strong>{file.name}</strong>
                <span className="meta">{formatBytes(file.size_bytes || 0)} · {format(file.lines || 0)} lines · {file.modified || ''}</span>
              </div>
              <pre>{file.content || ''}</pre>
            </section>
          ))
        )}
      </div>
    </>
  );
}
