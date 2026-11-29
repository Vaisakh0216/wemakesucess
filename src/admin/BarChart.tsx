import { useState } from 'react';

/**
 * Single-series daily bar chart in plain SVG (no chart library, so the admin
 * page stays small). One hue, thin bars with a 2px gap, rounded data-ends on
 * the baseline, a recessive gridline, and a hover tooltip per bar.
 */
export function BarChart({
  title,
  total,
  points,
  format = (n) => n.toLocaleString('en-IN'),
}: {
  title: string;
  total: string;
  points: { label: string; value: number }[];
  format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = 140;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = W / Math.max(1, points.length);
  const bw = Math.max(2, step - 2);
  const r = Math.min(4, bw / 2);
  const h = hover == null ? null : points[hover];

  return (
    <figure className="adm-chart">
      <figcaption>
        <span>{title}</span>
        <b>{total}</b>
      </figcaption>
      <div className="adm-plot">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${title}, daily. Highest ${format(max)}.`}>
          <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="adm-axis" />
          <line x1="0" x2={W} y1="0.5" y2="0.5" className="adm-grid" />
          {points.map((p, i) => {
            const bh = p.value ? Math.max(2, (p.value / max) * (H - 6)) : 0;
            const x = i * step + 1;
            const y = H - bh;
            const rr = Math.min(r, bh);
            return (
              <g key={p.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={i * step} y="0" width={step} height={H} fill="transparent" />
                {bh > 0 && (
                  <path
                    className={'adm-bar' + (hover === i ? ' on' : '')}
                    d={`M${x},${H} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + bw - rr} Q${x + bw},${y} ${x + bw},${y + rr} V${H} Z`}
                  />
                )}
              </g>
            );
          })}
        </svg>
        <span className="adm-max">{format(max)}</span>
        {h && hover != null && (
          <div className="adm-tip" style={{ left: `${Math.min(85, Math.max(15, ((hover + 0.5) / points.length) * 100))}%` }}>
            <span>{h.label}</span>
            <b>{format(h.value)}</b>
          </div>
        )}
      </div>
      <div className="adm-xaxis">
        <span>{points[0]?.label}</span>
        <span>{points.at(-1)?.label}</span>
      </div>
    </figure>
  );
}
