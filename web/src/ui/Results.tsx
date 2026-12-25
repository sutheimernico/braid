import { useMemo, useState } from 'react';
import { bruteSolved, bruteTries, finals, findings, neverSolved, type Finding, type Metric } from '../data/derive';
import { AgeSlider, Info, usePage } from './context';
import { CurveChart } from './CurveChart';
import { taskName } from './taskNames';

const outcome = (f: Finding): 'yes' | 'no' | 'open' | 'missed' => {
  const v = f.id === 'H5' ? f.score.verdict : f.verdict;
  return v === 'ahead' ? 'yes' : v === 'behind' ? 'no' : v;
};

export function Results({ onTask }: { onTask: (i: number) => void }) {
  const { run, t } = usePage();
  const [metric, setMetric] = useState<Metric>('solved');
  const own = useMemo(() => finals(Object.values(run.arms)[0]!), [run]);
  const never = useMemo(() => neverSolved(run), [run]);
  const blind = run.baselines.blind[String(run.k)] ?? 0;
  const budget = `${(bruteTries(run) / 1e6).toLocaleString(t.locale, { maximumFractionDigits: 0 })} ${t.results.million}`;
  const list = useMemo(() => findings(run), [run]);

  return (
    <section className="results wide" aria-labelledby="results-title">
      <div className="head">
        <h2 id="results-title">{t.results.title}</h2>
        <p className="big">{t.results.lead(own, blind)}</p>
        <p>{t.results.brute(Math.round(bruteSolved(run) * 100), budget)} {t.results.lost(never.tasks.length, never.brute)}</p>
        <p>{t.results.reach(run.ages[run.ages.length - 1]!.cap)}</p>
      </div>
      <CurveChart metric={metric} onMetric={setMetric} />
      {Object.keys(run.arms).length < 2 && <p className="none">{t.results.noArms}</p>}
      <div className="claims">
        <h3>{t.results.claims}<Info what={t.results.claims}>{t.results.claimsInfo}</Info></h3>
        <dl>
          {list.map((f) => {
            const o = outcome(f);
            const { claim, result } = t.finding(f);
            return (
              <div key={f.id} className={o === 'missed' ? 'no' : o}>
                <dt>{claim}</dt>
                <dd className="mark">{t.results.outcome[o]}</dd>
                <dd>{result}</dd>
              </div>
            );
          })}
        </dl>
      </div>
      <TaskGrid onTask={onTask} />
    </section>
  );
}

function TaskGrid({ onTask }: { onTask: (i: number) => void }) {
  const { run, t, age, lang } = usePage();
  const [at, setAt] = useState<number | null>(null);
  const tries = run.ages[age]!.tries;
  const solved = tries.filter(Boolean).length;
  const status = (i: number) => (tries[i] ? t.results.gridSolved(tries[i]!) : t.results.gridOpen);
  return (
    <div className="taskgrid">
      <div>
        <h3>{t.results.grid}<Info what={t.results.grid}>{t.results.gridInfo}</Info></h3>
        <p>{t.results.gridNote}</p>
        <AgeSlider />
        <p className="cellsay" aria-live="polite">
          {at === null ? <b>{t.hero.solved(solved, tries.length)}</b> : <><b>{taskName(run.tasks[at]!.name, lang)}</b><br />{status(at)}{run.ages[age]!.answers[at] && tries[at] ? <>: <code>{run.ages[age]!.answers[at]}</code></> : null}</>}
        </p>
      </div>
      <ul onMouseLeave={() => setAt(null)} data-testid="taskgrid">
        {run.tasks.map((task, i) => (
          <li key={task.name}>
            <button
              aria-label={`${taskName(task.name, lang)}, ${status(i)}, ${t.results.tryIt}`} data-solved={tries[i] ? true : undefined}
              onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => onTask(i)}
              // 1 attempt = full, k attempts = pale, on a log scale because each doubling costs the same.
              style={{ '--v': tries[i] ? (1 - (0.68 * Math.log2(tries[i]!)) / Math.log2(run.k)).toFixed(3) : 0 } as React.CSSProperties}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
