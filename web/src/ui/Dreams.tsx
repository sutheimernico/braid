import { useMemo, useState } from 'react';
import { dreamScore } from '../data/derive';
import type { DreamRow, Dreams as Data } from '../data/types';
import { Info, usePage, useWidth } from './context';
import { taskName } from './taskNames';

const COLOR = { learn: '#c23f27', frozen: '#47606a' };

/** Recorded test-time learning: one task at a time, the learner against its frozen twin. */
export function Dreams({ data }: { data: Data }) {
  const { t, lang } = usePage();
  const score = useMemo(() => dreamScore(data), [data]);
  // One entry per task and seed, those where only the learner succeeded first.
  const pairs = useMemo(() => {
    const m = new Map<string, { learn?: DreamRow; frozen?: DreamRow }>();
    for (const r of data.rows) {
      const k = `${r.task}|${r.seed}`;
      m.set(k, { ...m.get(k), [r.learn ? 'learn' : 'frozen']: r });
    }
    const rank = (p: { learn: DreamRow; frozen: DreamRow }) => (p.learn.right ? 0 : 2) + (p.frozen.right ? 1 : 0);
    return [...m.entries()].flatMap(([key, p]) => (p.learn && p.frozen ? [{ key, learn: p.learn, frozen: p.frozen }] : []))
      .sort((a, b) => rank(a) - rank(b) || b.learn.rounds.length - a.learn.rounds.length);
  }, [data]);
  const [key, setKey] = useState(pairs[0]?.key);
  const pair = pairs.find((p) => p.key === key) ?? pairs[0];
  const [round, setRound] = useState<number | null>(null);
  const [box, width] = useWidth<HTMLDivElement>();
  if (!pair) return null;

  const total = Math.max(pair.learn.rounds.length, pair.frozen.rounds.length);
  const r = Math.min(round ?? total - 1, total - 1);
  const H = 190;
  const X = (i: number) => 40 + (total > 1 ? i / (total - 1) : 0) * (width - 56);
  const Y = (v: number) => H - 24 - v * (H - 40);
  const path = (row: DreamRow) => `M${row.rounds.map((q, i) => `${X(i).toFixed(1)} ${Y(q.best).toFixed(1)}`).join('L')}`;
  const pc = (v: number) => v.toLocaleString(t.locale, { style: 'percent', maximumFractionDigits: 0 });
  const seeds = new Set(data.rows.map((x) => x.seed)).size;

  return (
    <section className="dreams" aria-labelledby="dreams-title">
      <div className="wide">
        <div className="head">
          <h2 id="dreams-title">{t.dreams.title}</h2>
          <p>{t.dreams.note}</p>
          <p className="big">{t.dreams.total(score)}</p>
        </div>
        <p className="recorded">{t.dreams.recorded}</p>
        <label className="choose">
          {t.dreams.pick}
          <select value={pair.key} onChange={(e) => { setKey(e.target.value); setRound(null); }}>
            {pairs.map((p) => (
              <option key={p.key} value={p.key}>
                {taskName(p.learn.task, lang)}{seeds > 1 ? `, ${t.results.seed(p.learn.seed)}` : ''}{p.learn.right ? ` ✓ ${t.dreams.learn}` : ''}{p.frozen.right ? ` ✓ ${t.dreams.frozen}` : ''}
              </option>
            ))}
          </select>
        </label>
        <div ref={box} className="trace">
          <h3>{t.dreams.near}<Info what={t.dreams.near}>{t.dreams.nearInfo}</Info></h3>
          {width > 0 && (
            <svg width={width} height={H} role="img" aria-label={t.dreams.near}>
              {[0, 0.5, 1].map((v) => <g key={v}><path d={`M40 ${Y(v)}H${width - 16}`} className="gridline" /><text x="34" y={Y(v) + 4} textAnchor="end">{pc(v)}</text></g>)}
              <path d={`M${X(r)} 10V${H - 24}`} className="cross" />
              <path d={path(pair.frozen)} stroke={COLOR.frozen} strokeWidth="2" fill="none" strokeLinejoin="round" />
              <path d={path(pair.learn)} stroke={COLOR.learn} strokeWidth="2.5" fill="none" strokeLinejoin="round" />
              {(['frozen', 'learn'] as const).map((k) => {
                const i = Math.min(r, pair[k].rounds.length - 1);
                return <circle key={k} cx={X(i)} cy={Y(pair[k].rounds[i]!.best)} r="5" fill={COLOR[k]} className="dot" />;
              })}
            </svg>
          )}
          <input type="range" min={0} max={total - 1} value={r} aria-label={t.dreams.round(r + 1)} aria-valuetext={t.dreams.round(r + 1)}
            style={{ '--p': total > 1 ? r / (total - 1) : 1 } as React.CSSProperties} onChange={(e) => setRound(Number(e.target.value))} />
        </div>
        <div className="twins">
          {(['learn', 'frozen'] as const).map((k) => {
            const row = pair[k];
            const i = Math.min(r, row.rounds.length - 1);
            const q = row.rounds[i]!;
            const n = row.samples.toLocaleString(t.locale);
            return (
              <div key={k} data-testid={`dream-${k}`}>
                <h3><svg width="22" height="8" aria-hidden="true"><path d="M1 4H21" stroke={COLOR[k]} strokeWidth="3" strokeLinecap="round" /></svg>{t.dreams[k]}</h3>
                <p>{t.dreams.best}, {t.dreams.round(i + 1)}: {pc(q.best)}</p>
                <p><code>{q.prog}</code></p>
                {i === row.rounds.length - 1 && <p className="verdict"><b>{row.right ? t.dreams.solvedAt(n) : row.prog ? t.dreams.fluke(n) : t.dreams.unsolved(n)}</b></p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
