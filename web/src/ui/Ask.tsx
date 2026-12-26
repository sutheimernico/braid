import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { SHOWN, askGoals, range } from '../data/derive';
import { parseOutput, type Problem } from '../data/examples';
import type { Asked } from '../data/types';
import { favourite, pool, question, type Fit } from '../engine/ask';
import { judge, type Example } from '../engine/judge';
import { run as execute, same, show, showValue, type Value } from '../engine/lang';
import { useSearch } from '../engine/useSearch';
import { Chart, type Series } from './Chart';
import { Info, usePage } from './context';
import { taskName } from './taskNames';
import type { Choice } from './TaskPanel';

const weightsUrl = (file: string) => new URL(`data/${file}`, document.baseURI).href;
const OPTIONS = 4;
export const INPUTS = pool(1);

/** The model collects every program that fits, then asks the visitor for the answer that tells them apart. */
export function Ask({ choice }: { choice: Choice | null }) {
  const { run, t, lang } = usePage();
  const helps = useMemo(() => run.ask?.helps ?? [], [run]);
  const [nth, setNth] = useState(0);
  const [own, setOwn] = useState<Choice | null>(choice);
  const [seen, setSeen] = useState(choice);
  if (seen !== choice) {
    setSeen(choice); // a task picked in the race above also comes here
    setOwn(choice);
  }
  const index = own ? (own.kind === 'bench' ? own.index : null) : (helps[nth % Math.max(1, helps.length)] ?? 0);
  const all = own?.kind === 'own' ? own.examples : run.tasks[index ?? 0]!.examples;
  const examples = useMemo(() => all.slice(0, SHOWN), [all]);
  const hidden = useMemo(() => all.slice(SHOWN), [all]);

  const { search, start } = useSearch();
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !box.current) return;
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '500px' });
    o.observe(box.current);
    return () => o.disconnect();
  }, [near]);
  const limit = run.ask?.opened ?? 500;
  const go = useCallback(() => {
    const model = { url: weightsUrl(run.ages[run.ages.length - 1]!.file), manifest: run.manifest };
    start({ model, examples, limit, keep: true });
  }, [run, examples, limit, start]);
  useEffect(() => {
    if (near) go();
  }, [near, go]);

  const found = useMemo<Fit[]>(
    () => (search.state === 'done' ? search.opened.flatMap((o) => (o.hits ?? []).map(([w, cost]) => ({ prog: [...o.prog, w], cost }))) : []),
    [search],
  );
  const [log, setLog] = useState<{ of: number; said: Example[]; left: Fit[] } | null>(null);
  const now = log?.of === search.run ? log : null; // answers belong to one search
  const left = now?.left ?? found;
  const said = now?.said ?? [];
  const q = useMemo(() => question(left, INPUTS), [left]);
  const options = q?.opinions.slice(0, OPTIONS) ?? [];
  const first = favourite(found);
  const best = favourite(left);

  const status = useRef<HTMLDivElement>(null);
  const answer = (value: Value) => {
    if (!q) return;
    setLog({ of: search.run, said: [...said, [q.input, value]], left: q.opinions.find((o) => same(o.value, value))?.fits ?? [] });
    status.current?.focus({ preventScroll: true }); // the button that was tapped is gone
  };
  const right = (f: Fit | null) => !!f && judge(f.prog, hidden).fits;

  return (
    <section className="asking" aria-labelledby="ask-title" ref={box}>
      <div className="wide">
        <div className="head">
          <h2 id="ask-title">{t.asking.title}</h2>
          <p className="big">{t.asking.intro}</p>
        </div>
        <div className="askgrid">
          <div className="known">
            <p className="rule">{t.asking.rule}</p>
            <h3 data-testid="asktask">{index === null ? t.task.own : taskName(run.tasks[index]!.name, lang)}</h3>
            {!own && <p>{t.asking.chosen}</p>}
            <ul className="examples">
              {[...examples, ...said].map(([x, y], i) => (
                <li key={i} className={i >= examples.length ? 'said' : undefined}>
                  {showValue(x)} <span aria-hidden="true">→</span> <b>{showValue(y)}</b>{i >= examples.length && <small>{t.asking.yours}</small>}
                </li>
              ))}
            </ul>
            <p className="acts">
              {helps.length > 1 && <button className="quiet" onClick={() => { setOwn(null); setNth((k) => (own ? k : k + 1)); }}>{t.asking.other}</button>}
              {now && <button className="quiet" onClick={() => { setLog(null); status.current?.focus({ preventScroll: true }); }}>{t.asking.reset}</button>}
            </p>
          </div>
          <div className="card" ref={status} tabIndex={-1} aria-live="polite" data-testid="askcard">
            {search.state === 'error' ? (
              <div role="alert"><p>{t.race.error}</p><p className="acts"><button className="act" onClick={go}>{t.retry}</button></p></div>
            ) : search.state !== 'done' ? <p>{t.asking.collecting}</p>
              : q ? (
                <>
                  <p className="count">{t.asking.count(left.length, q.opinions.length, options.length)}<Info what={t.asking.title}>{t.asking.info(limit)}</Info></p>
                  <h3>{t.asking.question} <code>{showValue(q.input)}?</code></h3>
                  <ul className="opinions">
                    {options.map((o) => (
                      <li key={JSON.stringify(o.value)}>
                        <button onClick={() => answer(o.value)}>
                          <b>{showValue(o.value)}</b>
                          <span>{t.asking.says(o.fits.length)} <code>{show(o.fits[0]!.prog)}</code></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <Other key={said.length} onAnswer={answer} />
                </>
              ) : !best ? <p className="lead2">{found.length ? t.asking.lost : t.asking.nothing(limit)}</p> : (
                <>
                  <p className="count">{t.asking.agree(left.length)}</p>
                  <p className="program">{show(best.prog).split(' ').map((w, i) => <code key={i}>{w}</code>)}</p>
                  {hidden.length > 0 && <p className="lead2">{right(best) ? t.asking.right(hidden.length) : t.asking.wrong(said.length)}</p>}
                  {first && said.length > 0 && (!hidden.length || right(best)) && !said.every(([x, y]) => same(execute(first.prog, x), y)) && (
                    <p>{t.asking.before} <code>{show(first.prog)}</code>{hidden.length > 0 && !right(first) ? t.asking.beforeWrong : '.'}</p>
                  )}
                </>
              )}
          </div>
        </div>
        <Score />
      </div>
    </section>
  );
}

/** For an answer none of the buttons offers. */
function Other({ onAnswer }: { onAnswer: (v: Value) => void }) {
  const { t } = usePage();
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const id = useId();
  if (text === null) return <button className="quiet" onClick={() => setText('')}>{t.asking.none}</button>;
  return (
    <form
      className="other"
      onSubmit={(e) => {
        e.preventDefault();
        const r = parseOutput(text);
        if ('value' in r) onAnswer(r.value);
        else setProblem(r.problem);
      }}
    >
      <label htmlFor={id}>{t.asking.type}</label>
      <span className="field">
        <input
          id={id} autoFocus value={text} autoComplete="off" spellCheck={false} aria-invalid={!!problem} aria-describedby={problem ? `${id}-p` : undefined}
          onChange={(e) => { setText(e.target.value); setProblem(null); }}
        />
        <button className="act" type="submit">{t.asking.send}</button>
      </span>
      {problem && <small id={`${id}-p`}>{t.task.problems[problem]}</small>}
    </form>
  );
}

function Score() {
  const { run, t } = usePage();
  const a = run.ask;
  const mine = a?.arms.braid;
  if (!a || !mine?.length) return null;
  const line = (group: string, name: string, label: string, color: string, v: number[], dashed = false): Series =>
    ({ group, name, label, color, dashed, pts: v.map((y, x) => ({ x, y })) });
  const s = t.asking;
  const series = [
    ...mine.map((r, i) => line('chosen', s.chosenLine, `${s.chosenLine}, ${t.results.nth(i + 1)}`, '#b87a00', r.chosen)),
    ...mine.map((r, i) => line('random', s.randomLine, `${s.randomLine}, ${t.results.nth(i + 1)}`, '#009a8c', r.random, true)),
    line('blind', s.blindLine, s.blindLine, '#405a62', a.blind.chosen, true),
  ];
  const at = (f: (r: Asked) => number) => range(mine.map(f));
  return (
    <div className="askscore">
      <Chart id="askchart" title={s.chart} info={s.chartInfo(a.opened)} axis={s.axis} series={series} format={(x) => t.n(x)} />
      <div className="reading" data-testid="askreading">
        <p><b>{s.result(at((r) => r.chosen[0]!), at((r) => r.chosen[1]!), at((r) => r.random[1]!), a.blind.chosen[1]!)}</b></p>
        <p>
          {s.later(mine[0]!.chosen.length - 1, at((r) => r.chosen[r.chosen.length - 1]!), at((r) => r.random[r.random.length - 1]!))}
          {!!a.arms.nosearch?.length && ` ${s.control(range(a.arms.nosearch.map((r) => r.chosen[1]!)))}`}
        </p>
        <p>{s.goals(askGoals(run))}</p>
        <p>{s.fair}</p>
      </div>
    </div>
  );
}
