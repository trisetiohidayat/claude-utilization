import type { ReactNode } from 'react';
import type { CSSProperties } from 'react';

type LoadingVariant = 'cards' | 'table' | 'detail' | 'metrics' | 'panel';
type LoadingDensity = 'default' | 'dense';

interface LoadingStateProps {
  variant: LoadingVariant;
  rows?: number;
  cols?: number;
  className?: string;
  label?: string;
  action?: ReactNode;
  density?: LoadingDensity;
}

export function LoadingState({ variant, rows = 4, cols = 4, className, label, action, density = 'default' }: LoadingStateProps) {
  const densityClass = density === 'dense' ? ' loading-dense' : '';

  if (variant === 'cards') {
    return (
      <div className={`loading-grid cards${densityClass}${className ? ` ${className}` : ''}`}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={`card item loading-card loading-motion${density === 'dense' ? ' loading-card-dense' : ''}`}
            style={
              {
                '--loading-delay': `${i * 160}ms`,
                '--loading-float-delay': `${i * 120}ms`,
                '--loading-sheen-delay': `${i * 140}ms`,
              } as CSSProperties
            }
          >
            <div className="loading-line loading-title" />
            <div className="loading-sheen" />
            <div className="loading-line loading-copy" />
            <div className="chips">
              <span className="loading-pill" />
              <span className="loading-pill" />
              <span className="loading-pill" />
            </div>
            <div className="loading-line loading-meta" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        className={`card panel loading-panel loading-motion${densityClass}${className ? ` ${className}` : ''}`}
        style={{ '--loading-float-delay': '0ms', '--loading-sheen-delay': '0ms' } as CSSProperties}
      >
        <div className="loading-table-head">
          <div>
            <div className="loading-line loading-title loading-title-sm" />
            {label && <div className="loading-line loading-copy loading-copy-sm" />}
          </div>
          {action}
        </div>
        <div className="loading-sheen" />
        <div className="table-wrap">
          <table aria-hidden="true">
            <thead>
              <tr>
                {Array.from({ length: cols }).map((_, i) => (
                  <th key={i}><span className="loading-line loading-th" /></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }).map((_, r) => (
                <tr
                  key={r}
                  className="loading-row"
                  style={
                    {
                      '--loading-delay': `${r * 130}ms`,
                      '--loading-float-delay': `${r * 90}ms`,
                    } as CSSProperties
                  }
                >
                  {Array.from({ length: cols }).map((__, c) => (
                    <td key={c}><span className={`loading-line loading-td${c === 0 ? ' loading-td-wide' : ''}`} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className={`detail-grid loading-detail${densityClass}${className ? ` ${className}` : ''}`}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={`card panel loading-panel loading-motion${density === 'dense' ? ' loading-panel-dense' : ''}`}
            style={
              {
                '--loading-delay': `${i * 160}ms`,
                '--loading-float-delay': `${i * 110}ms`,
                '--loading-sheen-delay': `${i * 130}ms`,
              } as CSSProperties
            }
          >
            <div className="loading-line loading-title loading-title-sm" />
            <div className="loading-sheen" />
            <div className="loading-line loading-copy loading-copy-sm" />
            <div className="loading-line loading-copy loading-copy-sm" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'metrics') {
    return (
      <div className={`grid kpis loading-metrics${densityClass}${className ? ` ${className}` : ''}`}>
        {Array.from({ length: rows * cols }).map((_, i) => (
          <div
            key={i}
            className={`card kpi loading-card loading-motion${density === 'dense' ? ' loading-card-dense' : ''}`}
            style={
              {
                '--loading-delay': `${i * 110}ms`,
                '--loading-float-delay': `${i * 80}ms`,
                '--loading-sheen-delay': `${i * 100}ms`,
              } as CSSProperties
            }
          >
            <div className="loading-line loading-value" />
            <div className="loading-sheen" />
            <div className="loading-line loading-label" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`card panel loading-panel loading-motion${densityClass}${className ? ` ${className}` : ''}`}
      style={{ '--loading-float-delay': '0ms', '--loading-sheen-delay': '0ms' } as CSSProperties}
    >
      <div className="loading-line loading-title" />
      <div className="loading-sheen" />
      <div className="loading-line loading-copy" />
      <div className="loading-line loading-copy" />
    </div>
  );
}
