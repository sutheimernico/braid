import { useState } from 'react';
import { Info, usePage, useWidth } from './context';

export type Series = { group: string; name: string; label: string; color: string; dashed?: boolean; pts: { x: number; y: number }[] };
type Props = {
  title: string; info: string; axis: string; series: Series[]; refs?: { name: string; y: number }[];
  /** log: each step multiplies; the ticks are then the measured values */
  log?: boolean;
  /** ticks that stay put when the series change */
  domain?: number[]; children?: React.ReactNode; format: (x: number) => string; id: string;
};
const M = { top: 14, right: 20, bottom: 50, left: 40 };

/** Seconds between time ticks: the smallest round step that leaves at most `n` of them. */
const STEPS = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200, 10800, 21600];
const timeStep = (max: number, n: number) => STEPS.find((s) => max / s <= n) ?? max;

/** Solved tasks (0 to 100) against time or work. The scale always starts at 0 and ends at 100. */
export function Chart({ title, info, axis, series, refs = [], log = false, domain, children, format, id }: Props) {
  const { t } = usePage();
  const [box, width] = useWidth<HTMLDivElement>();
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const height = width < 600 ? 300 : 360;
  // Over time every run saves on the same schedule, a second apart at most: the n-th points belong together.
  const longest = series.reduce<Series['pts']>((a, s) => (s.pts.length > a.length ? s.pts : a), []);
  const xs = log ? [...new Set(series.flatMap((s) => s.pts.map((p) => p.x)))].sort((a, b) => a - b) : longest.map((p) => p.x);
  const wide = domain ?? xs;
  const lo = log ? Math.log10(wide[0]!) - 0.18 : 0;
  const hi = log ? Math.log10(wide[wide.length - 1]!) + 0.18 : Math.max(1e-9, wide[wide.length - 1]!);
  const X = (v: number) => M.left + (((log ? Math.log10(v) : v) - lo) / (hi - lo)) * (width - M.left - M.right);
  const Y = (v: number) => height - M.bottom - v * (height - M.top - M.bottom);
  const pct = (v: number) => t.n(v * 100);
  const step = timeStep(hi, width < 600 ? 3 : 6);
  const ticks = log ? wide : Array.from({ length: Math.floor(hi / step + 1e-9) + 1 }, (_, i) => i * step);
  const nearest = (s: Series, x: number) => {
    if (log) return s.pts.find((p) => p.x === x);
    return s.pts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  };
  const hx = hover === null ? null : xs[hover]!;
  /** A reference label goes to the end of its line, above or below, where the curves leave it free. */
  const place = (r: { name: string; y: number }) => {
    const w = (r.name.length + 4) * 7;
    const spots = [false, true].flatMap((left) => [Y(r.y) - 6, Y(r.y) + 16].map((y) => {
      const from = left ? M.left : width - M.right - w;
      const hits = series.reduce((n, s) => n + s.pts.slice(1).filter((q, i) => {
        const p = s.pts[i]!;
        return Array.from({ length: 9 }, (_, k) => k / 8).some((k) => {
          const [x, v] = [X(p.x + (q.x - p.x) * k), Y(p.y + (q.y - p.y) * k)];
          return x > from - 4 && x < from + w + 4 && v > y - 14 && v < y + 5;
        });
      }).length, 0);
      return { left, y, hits };
    }));
    return spots.reduce((a, b) => (b.hits < a.hits ? b : a));
  };
  const groups = [...new Map(series.map((s) => [s.group, s])).values()];

  return (
    <figure className="chart" ref={box} data-testid={id}>
      <figcaption>
        <h3>{title}<Info what={title}>{info}</Info></h3>
        <button className="quiet" onClick={() => setTable(!table)}>{table ? t.results.plot : t.results.table}</button>
        {children}
        <ul className="legend">
          {groups.map((g) => (
            <li key={g.group}><svg width="24" height="8" aria-hidden="true"><path d="M2 4H22" stroke={g.color} strokeWidth="3" strokeLinecap="round" strokeDasharray={g.dashed ? '5 6' : undefined} /></svg>{g.name}</li>
          ))}
        </ul>
      </figcaption>
      {table ? (
        <div className="scroll">
          <table>
            <thead><tr><th scope="col">{axis}</th>{series.map((s) => <th scope="col" key={s.label}>{s.label}</th>)}</tr></thead>
            <tbody>
              {xs.map((x, i) => <tr key={x}><th scope="row">{format(x)}</th>{series.map((s) => { const p = log ? s.pts.find((q) => q.x === x) : s.pts[i]; return <td key={s.label}>{p ? pct(p.y) : '–'}</td>; })}</tr>)}
              {refs.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td colSpan={series.length}>{pct(r.y)}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : width > 0 && (
        <div className="plot">
          <svg
            width={width} height={height} role="img" tabIndex={0} aria-label={title}
            onPointerMove={(e) => {
              const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
              setHover(xs.reduce((b, x, i) => (Math.abs(X(x) - px) < Math.abs(X(xs[b]!) - px) ? i : b), 0));
            }}
            onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
              if (!d) return;
              e.preventDefault();
              setHover((h) => Math.max(0, Math.min(xs.length - 1, (h ?? (d > 0 ? -1 : xs.length)) + d)));
            }}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <g key={v}><path d={`M${M.left} ${Y(v)}H${width - M.right}`} className="gridline" /><text x={M.left - 8} y={Y(v) + 4} textAnchor="end">{pct(v)}</text></g>
            ))}
            {ticks.map((v) => <text key={v} x={X(v)} y={height - 28} textAnchor={!log && v === 0 ? 'start' : X(v) > width - 45 && !log ? 'end' : 'middle'}>{format(v)}</text>)}
            <text x={width - M.right} y={height - 6} textAnchor="end" className="axis">{axis}</text>
            {refs.map((r) => <path key={r.name} d={`M${M.left} ${Y(r.y)}H${width - M.right}`} className="ref" />)}
            {hx !== null && <path d={`M${X(hx)} ${M.top}V${height - M.bottom}`} className="cross" />}
            {series.map((s) => (
              <g key={s.label}>
                <path d={`M${s.pts.map((p) => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('L')}`} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 6' : undefined} />
                {(log || s.pts.length === 1) && s.pts.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r="5" fill={s.color} className="dot" />)}
              </g>
            ))}
            {refs.map((r) => { const l = place(r); return <text key={r.name} x={l.left ? M.left + 4 : width - M.right} y={l.y} textAnchor={l.left ? 'start' : 'end'} className="refname">{r.name}: {pct(r.y)}</text>; })}
            {hx !== null && !log && series.map((s) => {
              const p = nearest(s, hx)!;
              return <circle key={s.label} cx={X(p.x)} cy={Y(p.y)} r="5" fill={s.color} className="dot" />;
            })}
          </svg>
          {hx !== null && (
            <div className="tip" role="status" style={X(hx) > width / 2 ? { right: width - X(hx) + 12 } : { left: X(hx) + 12 }}>
              <small>{format(hx)}</small>
              {groups.map((g) => {
                const v = series.filter((s) => s.group === g.group).flatMap((s) => nearest(s, hx)?.y ?? []);
                if (!v.length) return null;
                const [a, b] = [pct(Math.min(...v)), pct(Math.max(...v))];
                return <p key={g.group}><i style={{ background: g.color }} /><b>{a === b ? a : `${a}–${b}`}</b> {g.name}</p>;
              })}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
