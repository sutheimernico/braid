import { useMemo, useState } from 'react';
import { FIRST_VERSION, OWN, blindLevels, finals, findings, goals, levels, SHOWN, type Shown } from '../data/derive';
import type { ArmRun, Budgets } from '../data/types';
import { Chart, type Series } from './Chart';
import { AgeSlider, Info, ageText, usePage } from './context';
import { taskName } from './taskNames';

/** Fixed colour per arm, never per rank. */
const COLOR: Record<string, string> = { braid: '#b87a00', nosearch: '#2563b8' };
const OTHER = '#009a8c';
const BLIND = '#405a62';

export function Results({ onTask }: { onTask: (i: number) => void }) {
  const { run, t } = usePage();
  const mine = run.arms[OWN];
  const blind = run.blind[String(run.opened)]?.solved;
  const refLevels = useMemo(() => blindLevels(run), [run]);
  const list = useMemo(() => findings(run), [run]);

  const runs = Object.entries(run.arms).flatMap(([arm, all]) => all.map((r, i) => ({ arm, r, nth: i + 1 })));
  const line = (arm: string, nth: number, pts: Series['pts']): Series => {
    const name = t.results.arms[arm] ?? arm;
    return { group: arm, name, label: `${name}, ${t.results.nth(nth)}`, color: COLOR[arm] ?? OTHER, pts };
  };
  const overTime = runs.map(({ arm, r, nth }) => line(arm, nth, r.curve.map(([x, y]) => ({ x, y }))));
  const eight = !!run.blind_eight && runs.every(({ r }) => Object.keys(r.eight ?? {}).length > 0);
  const [shown, setShown] = useState<Shown>(4);
  const of = (r: ArmRun, k: Shown) => (k === 8 ? r.eight : r.budgets) ?? {};
  const points = (b: Budgets) => Object.entries(b).map(([k, v]) => ({ x: Number(k), y: v.solved })).sort((p, q) => p.x - q.x);
  // Until the budgets are measured, the last checkpoint is the one point that is known.
  const measured = runs.some(({ r }) => Object.keys(r.budgets).length > 1);
  const overWork = [
    ...runs.map(({ arm, r, nth }) => {
      const pts = points(of(r, shown));
      return line(arm, nth, pts.length ? pts : [{ x: run.opened, y: r.curve[r.curve.length - 1]![1] }]);
    }),
    { group: 'blind', name: t.results.blind, label: t.results.blind, color: BLIND, dashed: true, pts: points((shown === 8 ? run.blind_eight : run.blind) ?? {}) },
  ];
  const budgets = [...new Set([run.opened, ...refLevels.map((l) => l.opened), ...runs.flatMap(({ r }) => [...points(of(r, 4)), ...points(of(r, 8))].map((p) => p.x))])].sort((a, b) => a - b);
  const clock = (s: number) => (s === 0 ? '0' : s < 60 ? `${t.n(s)} s` : ageText(t, s, 1));

  return (
    <section className="results wide" aria-labelledby="results-title">
      <div className="head">
        <h2 id="results-title">{t.results.title}</h2>
        {mine && blind !== undefined ? <p className="big">{t.results.lead(finals(mine), run.opened, blind)} {t.results.goals(goals(run))}</p> : <p className="big">{t.results.noOwn}</p>}
        {mine?.length === 1 && <p>{t.results.single}</p>}
      </div>
      {overTime.length > 0 && (
        <Chart
          id="overtime" title={t.results.time} info={t.results.timeInfo} axis={t.results.timeAxis} series={overTime} format={clock}
          refs={refLevels.map((l) => ({ name: t.results.blindRef(l.opened), y: l.solved }))}
        />
      )}
      {!run.arms.nosearch && <p className="none">{t.results.noArms}</p>}
      <div className="split">
        <div>
          <Chart id="overwork" title={t.results.work} info={t.results.workInfo} axis={t.results.workAxis} series={overWork} log domain={budgets} format={(x) => t.n(x)}>
            {eight && (
              <div className="switch" role="group" aria-label={t.results.shown}>
                {([4, 8] as const).map((k) => <button key={k} aria-pressed={shown === k} onClick={() => setShown(k)}>{t.results.examples(k)}</button>)}
              </div>
            )}
          </Chart>
          <div className="reading" data-testid="reading" aria-live="polite">
            <p><b>{t.results.levels(levels(run, shown))}</b></p>
            {eight && <p>{shown === 8 ? t.results.work8 : t.results.work4}</p>}
            {shown === 8 && <p>{t.results.after}</p>}
          </div>
          {!measured && <p className="none">{t.results.workMissing(run.opened)}</p>}
        </div>
        {list.length > 0 && (
          <div className="claims">
            <h3>{t.results.claims}<Info what={t.results.claims}>{t.results.claimsInfo}</Info></h3>
            <p>{t.results.claimsFor(SHOWN)}</p>
            <dl>
              {list.map((f) => {
                const { claim, result } = t.finding(f);
                return (
                  <div key={f.id === 'arm' ? f.arm : f.id === 'goal' ? f.opened : f.id} className={f.verdict}>
                    <dt>{claim}</dt>
                    <dd className="mark">{t.results.outcome[f.verdict]}</dd>
                    <dd>{result}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        )}
      </div>
      <TaskGrid onTask={onTask} />
    </section>
  );
}

function TaskGrid({ onTask }: { onTask: (i: number) => void }) {
  const { run, t, age, lang } = usePage();
  const [at, setAt] = useState<number | null>(null);
  const { tasks } = run.ages[age]!;
  const solved = tasks.filter(([right]) => right).length;
  const status = (i: number) => (tasks[i]![0] ? t.results.gridSolved : t.results.gridOpen);
  const blindNeeds = (i: number) => blindLevels(run).find((l) => run.blind[String(l.opened)]!.tasks[i])?.opened ?? null;
  return (
    <div className="taskgrid">
      <div>
        <h3>{t.results.grid}<Info what={t.results.grid}>{t.results.gridInfo((run.width ?? 8) > 1)}</Info></h3>
        <p>{t.results.gridNote}</p>
        <AgeSlider />
        <p className="cellsay" aria-live="polite">
          {at === null ? <b>{t.hero.solved(solved, tasks.length)}</b> : (
            <><b>{taskName(run.tasks[at]!.name, lang)}</b><br />{status(at)}{tasks[at]![0] && tasks[at]![3] ? <>: <code>{tasks[at]![3]}</code></> : null}<br />{t.results.gridBlind(blindNeeds(at))}</>
          )}
        </p>
      </div>
      <ul onMouseLeave={() => setAt(null)} data-testid="taskgrid">
        {run.tasks.map((task, i) => (
          <li key={task.name}>
            <button
              aria-label={`${taskName(task.name, lang)}, ${status(i)}, ${t.results.tryIt}`} data-solved={tasks[i]![0] ? true : undefined}
              onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => onTask(i)}
              // 1 place = full, the whole budget = pale, on a log scale because each doubling costs the same.
              style={{ '--v': tasks[i]![0] ? (1 - (0.68 * Math.log2(tasks[i]![2])) / Math.log2(run.opened)).toFixed(3) : 0 } as React.CSSProperties}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The first version missed its goal. Saying so explains why this one looks at every step. */
export function Before() {
  const { run, t } = usePage();
  const f = FIRST_VERSION;
  const rows = [
    ...f.solved.map((v, i) => ({ name: t.before.first(i + 1), v, now: false })),
    ...(run.arms[OWN] ?? []).map((r, i) => ({ name: t.before.now(i + 1), v: Math.round(r.curve[r.curve.length - 1]![1] * 100), now: true })),
  ];
  return (
    <section className="before" aria-labelledby="before-title">
      <div className="wide">
        <div className="head">
          <h2 id="before-title">{t.before.title}</h2>
          <p>{t.before.text({ solved: f.solved.join(t.locale === 'de-DE' ? ' und ' : ' and '), goal: f.goal, stuck: f.stuckAt, longer: f.longer })}</p>
          <p>{t.before.why(f.stuckAt, f.longer)}</p>
        </div>
        <figure>
          <ul>
            {rows.map((r, i) => (
              <li key={r.name} className={r.now ? 'now' : undefined}>
                <span>{r.name}</span>
                <span className="track"><i style={{ width: `${r.v}%` }} />{!r.now && <em style={{ left: `${f.goal}%` }}>{i === 0 && <small>{t.before.goal(f.goal)}</small>}</em>}</span>
                <b>{r.v}</b>
              </li>
            ))}
          </ul>
          <figcaption>{t.before.note(f.attempts, run.opened)}</figcaption>
        </figure>
      </div>
    </section>
  );
}
