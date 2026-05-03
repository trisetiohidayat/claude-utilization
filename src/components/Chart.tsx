import { useCallback, useRef, useState } from 'react';
import type { DailyModelTokens } from '../api/types';
import { obj } from '../utils/format';

const COLORS = ['#38bdf8', '#a78bfa', '#22c55e', '#f59e0b', '#fb7185', '#34d399', '#f97316', '#818cf8'];
const W = 860, H = 210, MT = 14, MR = 14, MB = 38, ML = 58;
const gW = W - ML - MR, gH = H - MT - MB;

type Point = { x: number; y: number };

function fmtY(v: number) {
  if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return Math.round(v / 1e3) + 'K';
  return String(v);
}

function fmtN(v: number) {
  if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return Math.round(v / 1e3) + 'K';
  return String(v || 0);
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'series';
}

function buildSmoothPath(points: Point[]) {
  if (points.length < 2) return points.map((p) => `M ${p.x} ${p.y}`).join(' ');
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function buildAreaPath(points: Point[], baseY: number) {
  if (!points.length) return '';
  const line = buildSmoothPath(points);
  const last = points[points.length - 1];
  return `${line} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`;
}

interface ChartProps {
  rawData: DailyModelTokens[];
}

export function ModelChart({ rawData }: ChartProps) {
  const days = rawData.slice(-30);
  if (days.length < 2) return null;

  const modelSet = new Set<string>();
  days.forEach((d) => Object.keys(obj(d.tokensByModel)).forEach((m) => modelSet.add(m)));
  const models = [...modelSet];
  if (!models.length) return null;

  const colorOf = (m: string) => COLORS[models.indexOf(m) % COLORS.length];

  const totals = days.map((d) => {
    const t = obj<Record<string, number>>(d.tokensByModel);
    return models.reduce((s, m) => s + (t[m] || 0), 0);
  });
  const maxY = Math.max(...totals, 1);

  const xOf = (i: number) => ML + (i / (days.length - 1)) * gW;
  const yOf = (v: number) => MT + gH - (v / maxY) * gH;

  const Y_TICKS = 4;
  const gridLines = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
    const v = (i / Y_TICKS) * maxY;
    const y = yOf(v);
    return (
      <g key={i}>
        <line x1={ML} y1={y} x2={W - MR} y2={y} stroke="#1e3050" strokeWidth="1" />
        <text x={ML - 6} y={y} textAnchor="end" dominantBaseline="middle" fill="#64748b" fontSize="10" fontFamily="Fira Code,monospace">{fmtY(v)}</text>
      </g>
    );
  });

  const xLabelEvery = Math.max(1, Math.ceil(days.length / 7));
  const xLabels = days.map((d, i) => {
    if (i % xLabelEvery !== 0 && i !== days.length - 1) return null;
    const label = (d.date || '').slice(5);
    return <text key={i} x={xOf(i)} y={H - 6} textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="Fira Code,monospace">{label}</text>;
  });

  const series = models.map((m) => {
    const points = days.map((d, i) => ({
      x: xOf(i),
      y: yOf(obj<Record<string, number>>(d.tokensByModel)[m] || 0),
    }));
    const base = MT + gH;
    const id = slugify(m);
    return {
      model: m,
      id,
      color: colorOf(m),
      points,
      area: buildAreaPath(points, base),
      line: buildSmoothPath(points),
      last: points[points.length - 1],
    };
  });

  const colW = gW / (days.length - 1);

  return (
    <section className="card panel" style={{ marginTop: 14 }}>
      <h2>
        Model usage over time{' '}
        <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>tokens / day · last 30 days</span>
      </h2>
      <ChartInteractive days={days} series={series} gridLines={gridLines} xLabels={xLabels} colW={colW} xOf={xOf} yOf={yOf} fmtN={fmtN} />
    </section>
  );
}

interface InteractiveProps {
  days: DailyModelTokens[];
  series: Array<{
    model: string;
    id: string;
    color: string;
    points: Point[];
    area: string;
    line: string;
    last: Point;
  }>;
  gridLines: React.ReactNode;
  xLabels: React.ReactNode;
  colW: number;
  xOf: (i: number) => number;
  yOf: (v: number) => number;
  fmtN: (v: number) => string;
}

function ChartInteractive({ days, series, gridLines, xLabels, colW, xOf, yOf, fmtN }: InteractiveProps) {
  const cursorRef = useRef<SVGLineElement>(null);
  const hiddenRef = useRef(new Set<string>());
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const handleLegendClick = useCallback((m: string, el: HTMLElement) => {
    const hidden = hiddenRef.current;
    hidden.has(m) ? hidden.delete(m) : hidden.add(m);
    el.classList.toggle('dimmed', hidden.has(m));
    if (wrapRef.current) {
      wrapRef.current.querySelectorAll(`[data-model="${CSS.escape(m)}"]`).forEach((node) => {
        const el = node as SVGElement;
        el.style.opacity = hidden.has(m) ? '0' : '';
        el.style.pointerEvents = hidden.has(m) ? 'none' : '';
      });
    }
  }, []);

  const hoveredDay = hoveredIndex === null ? null : days[hoveredIndex];
  const hoveredX = hoveredIndex === null ? null : xOf(hoveredIndex);
  const hoveredValues = hoveredDay
    ? series
        .map((m) => ({ name: m.model, value: obj<Record<string, number>>(hoveredDay.tokensByModel)[m.model] || 0, color: m.color }))
        .filter((v) => v.value > 0 && !hiddenRef.current.has(v.name))
        .sort((a, b) => b.value - a.value)
    : [];

  return (
    <>
      <div className="chart-legend">
        {series.map(({ model, color }) => (
          <span
            key={model}
            className="chart-legend-item"
            data-model={model}
            style={{ '--c': color } as React.CSSProperties}
            onClick={(e) => handleLegendClick(model, e.currentTarget as HTMLElement)}
          >
            <span className="chart-legend-dot" />
            {model}
          </span>
        ))}
      </div>
      <div className="chart-wrap" ref={wrapRef}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} aria-label="Model token usage over time">
          <defs>
            <filter id="chart-glow" x="-20%" y="-20%" width="140%" height="160%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feColorMatrix
                in="blur"
                type="matrix"
                values="1 0 0 0 0
                        0 1 0 0 0
                        0 0 1 0 0
                        0 0 0 0.55 0"
              />
            </filter>
            <linearGradient id="chart-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(8, 15, 28, 0.96)" />
              <stop offset="100%" stopColor="rgba(8, 15, 28, 0.72)" />
            </linearGradient>
            <linearGradient id="chart-grid-fade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(148, 163, 184, 0.02)" />
              <stop offset="50%" stopColor="rgba(148, 163, 184, 0.08)" />
              <stop offset="100%" stopColor="rgba(148, 163, 184, 0.02)" />
            </linearGradient>
            {series.map(({ id, color }) => (
              <linearGradient key={id} id={`chart-area-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.28" />
                <stop offset="65%" stopColor={color} stopOpacity="0.08" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          <rect x="0" y="0" width={W} height={H} rx="12" fill="url(#chart-bg)" />
          {Array.from({ length: 6 }, (_, i) => {
            const x = ML + (i / 5) * gW;
            return <line key={i} x1={x} y1={MT} x2={x} y2={MT + gH} stroke="url(#chart-grid-fade)" strokeWidth="1" />;
          })}
          {gridLines}
          {hoveredX !== null && (
            <>
              <rect x={hoveredX - colW / 2} y={MT} width={colW} height={gH} className="chart-hover-band" />
              <line x1={hoveredX} y1={MT} x2={hoveredX} y2={MT + gH} className="chart-hover-line" />
            </>
          )}
          <line x1={ML} y1={MT} x2={ML} y2={MT + gH} stroke="#2b3d57" strokeWidth="1" />
          {series.map(({ model, id, color, area, line, last }) => {
            const activeValue = hoveredDay ? (obj<Record<string, number>>(hoveredDay.tokensByModel)[model] || 0) : 0;
            const activeY = hoveredDay ? yOf(activeValue) : last.y;
            return (
              <g key={model} data-model={model}>
                <path d={area} fill={`url(#chart-area-${id})`} opacity="0.9" />
                <path d={line} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" filter="url(#chart-glow)" opacity="0.96" />
                <circle cx={last.x} cy={last.y} r="4.2" fill={color} opacity="0.96" stroke="rgba(8, 15, 28, 0.96)" strokeWidth="2" />
                {hoveredX !== null && hoveredIndex !== null && activeValue > 0 && !hiddenRef.current.has(model) && (
                  <>
                    <circle cx={hoveredX} cy={activeY} r="5.5" fill={color} stroke="rgba(8, 15, 28, 0.96)" strokeWidth="2" />
                    <circle cx={hoveredX} cy={activeY} r="11" fill={color} opacity="0.16" />
                  </>
                )}
              </g>
            );
          })}
          <line
            ref={cursorRef}
            className="chart-cursor"
            x1="-100" y1={MT} x2="-100" y2={MT + gH}
            stroke="#475569" strokeWidth="1" strokeDasharray="3 2"
            pointerEvents="none"
          />
          {days.map((_, i) => {
            const x = xOf(i) - colW / 2;
            return (
              <rect
                key={i}
                className="chart-col"
                x={x} y={MT} width={colW} height={gH}
                fill="transparent"
                onMouseEnter={() => {
                  const xi = xOf(i);
                  setHoveredIndex(i);
                  if (cursorRef.current) {
                    cursorRef.current.setAttribute('x1', String(xi));
                    cursorRef.current.setAttribute('x2', String(xi));
                  }
                }}
                onMouseMove={(e) => {
                  if (!wrapRef.current) return;
                  const rect = wrapRef.current.getBoundingClientRect();
                  let x = e.clientX - rect.left + 14;
                  let y = e.clientY - rect.top - 86;
                  if (x + 190 > rect.width) x = e.clientX - rect.left - 204;
                  if (y < 0) y = 4;
                  setTooltipPos({ x, y });
                }}
                onMouseLeave={() => {
                  if (cursorRef.current) {
                    cursorRef.current.setAttribute('x1', '-100');
                    cursorRef.current.setAttribute('x2', '-100');
                  }
                  setHoveredIndex(null);
                }}
              />
            );
          })}
          {xLabels}
        </svg>
        <div
          className={`chart-tooltip${hoveredDay && hoveredValues.length ? ' visible' : ''}`}
          style={{ left: tooltipPos.x, top: tooltipPos.y }}
        >
          {hoveredDay && hoveredValues.length ? (
            <>
              <div className="tt-date">{hoveredDay.date || ''}</div>
              {hoveredValues.map(({ name, value, color }) => (
                <div key={name} className="tt-row">
                  <span className="tt-name">
                    <span className="tt-dot" style={{ background: color }} />
                    {name}
                  </span>
                  <strong>{fmtN(value)}</strong>
                </div>
              ))}
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
