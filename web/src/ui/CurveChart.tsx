import { useMemo, useState } from 'react';
import { bruteSolved, type Metric } from '../data/derive';
import { Info, usePage, useWidth } from './context';

/** Fixed colour per arm, never per rank. */
export const ARM_COLOR: Record<string, string> = { selfplay: '#b87a00', random: '#2563b8', flood: '#a02c74', nogate: '#009a8c' };
const M = { top: 14, right: 16, bottom: 34, left: 44 };

function niceStep(max: number, n: number): number {
  const raw = max / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
}

export function CurveChart({ metric, onMetric }: { metric: Metric; onMetric: (m: Metric) => void }) {
  const { run, t } = usePage();
  const [box, width] = useWidth<HTMLDivElement>();
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  const lines = useMemo(
    () => Object.entries(run.arms).flatMap(([arm, runs]) => runs.map((r) => ({ arm, seed: r.seed, pts: r.curve.map((p) => ({ x: p.compute, y: p[metric] })) }))),
    [run, metric],
  );
  const arms = Object.keys(run.arms);
  const refs = [
    ...Object.entries(run.baselines.blind).map(([k, v]) => ({ name: t.results.refs.blind(Number(k).toLocaleString(t.locale)), v })),
    { name: t.results.refs.brute, v: bruteSolved(run) },
  ];
  const height = width < 600 ? 300 : 380;
  const xMax = Math.max(...lines.flatMap((l) => l.pts.map((p) => p.x)));
  const yTop = Math.max(...lines.flatMap((l) => l.pts.map((p) => p.y)), ...refs.map((r) => r.v)) * 1.08;
  const yStep = niceStep(yTop, 5);
  const xStep = niceStep(xMax, width < 600 ? 3 : 6);
  const X = (v: number) => M.left + (v / xMax) * (width - M.left - M.right);
  const Y = (v: number) => height - M.bottom - (v / yTop) * (height - M.top - M.bottom);
  const n100 = (v: number) => (v * 100).toLocaleString(t.locale, { maximumFractionDigits: 1 });
  const million = (v: number) => `${(v / 1e6).toLocaleString(t.locale, { maximumFractionDigits: 1 })} ${t.results.million}`;

  // The crosshair snaps to the evaluation points of the first run; others show their nearest one.
  const xs = lines[0]!.pts.map((p) => p.x);
  const nearest = (pts: { x: number; y: number }[], x: number) => pts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  const hx = hover === null ? null : xs[hover]!;
  const name = (arm: string) => t.results.arms[arm] ?? arm;

  return (
    <figure className="chart" ref={box}>
      <figcaption>
        <h3>{t.results.chart}<Info what={t.results.chart}>{t.results.chartInfo}</Info></h3>
        <div className="controls">
          <div className="switch" role="group" aria-label={t.results.metricLabel}>
            {(['solved', 'pass1'] as const).map((m) => (
              <button key={m} aria-pressed={metric === m} onClick={() => onMetric(m)}>{t.results.metric[m]}</button>
            ))}
          </div>
          <button className="quiet" onClick={() => setTable(!table)}>{table ? t.results.plot : t.results.table}</button>
        </div>
        <ul className="legend">
          {arms.map((a) => <li key={a}><svg width="22" height="8" aria-hidden="true"><path d="M1 4H21" stroke={ARM_COLOR[a] ?? '#47606a'} strokeWidth="3" strokeLinecap="round" /></svg>{name(a)}</li>)}
        </ul>
      </figcaption>
      {table ? (
        <div className="scroll">
          <table>
            <thead><tr><th scope="col">{t.results.compute}</th>{lines.map((l) => <th scope="col" key={l.arm + l.seed}>{name(l.arm)}, {t.results.seed(l.seed)}</th>)}</tr></thead>
            <tbody>
              {xs.map((x) => <tr key={x}><th scope="row">{million(x)}</th>{lines.map((l) => <td key={l.arm + l.seed}>{n100(nearest(l.pts, x).y)}</td>)}</tr>)}
              {refs.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td colSpan={lines.length}>{n100(r.v)}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : width > 0 && (
        <div className="plot">
          <svg
            width={width} height={height} role="img" tabIndex={0} aria-label={t.results.chart}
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
            {Array.from({ length: Math.floor(yTop / yStep) + 1 }, (_, i) => i * yStep).map((v) => (
              <g key={v}><path d={`M${M.left} ${Y(v)}H${width - M.right}`} className="gridline" /><text x={M.left - 8} y={Y(v) + 4} textAnchor="end">{n100(v)}</text></g>
            ))}
            {Array.from({ length: Math.floor(xMax / xStep) + 1 }, (_, i) => i * xStep).map((v) => (
              <text key={v} x={X(v)} y={height - 10} textAnchor={v === 0 ? 'start' : 'middle'}>{million(v)}</text>
            ))}
            {refs.map((r) => (
              <g key={r.name}><path d={`M${M.left} ${Y(r.v)}H${width - M.right}`} className="ref" /><text x={width - M.right} y={Y(r.v) - 6} textAnchor="end" className="refname">{r.name}: {n100(r.v)}</text></g>
            ))}
            {hx !== null && <path d={`M${X(hx)} ${M.top}V${height - M.bottom}`} className="cross" />}
            {lines.map((l) => (
              <path key={l.arm + l.seed} d={`M${l.pts.map((p) => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('L')}`} fill="none" stroke={ARM_COLOR[l.arm] ?? '#47606a'} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {hx !== null && lines.map((l) => {
              const p = nearest(l.pts, hx);
              return <circle key={l.arm + l.seed} cx={X(p.x)} cy={Y(p.y)} r="4.5" fill={ARM_COLOR[l.arm] ?? '#47606a'} className="dot" />;
            })}
          </svg>
          {hx !== null && (
            <div className="tip" role="status" style={X(hx) > width / 2 ? { right: width - X(hx) + 12 } : { left: X(hx) + 12 }}>
              <small>{million(hx)}</small>
              {arms.map((a) => {
                const v = lines.filter((l) => l.arm === a).map((l) => nearest(l.pts, hx).y);
                const lo = n100(Math.min(...v));
                const hi = n100(Math.max(...v));
                return <p key={a}><i style={{ background: ARM_COLOR[a] ?? '#47606a' }} /><b>{lo === hi ? lo : `${lo}–${hi}`}</b> {name(a)}</p>;
              })}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
