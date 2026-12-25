import { useEffect, useMemo, useState } from 'react';
import { logAt } from '../data/derive';
import { examplesFor, sift, type Fate } from '../engine/gate';
import { parse, show, showValue } from '../engine/lang';
import { useSolver } from '../engine/useSolver';
import { AgeSlider, Info, usePage, useReducedMotion } from './context';
import { weightsUrl } from './Hero';
import { usePlayback } from './usePlayback';

const TRIES = 8; // attempts per task during training
const FATES: Fate[] = ['task', 'crash', 'constant', 'same', 'known', 'exam'];

/** The training loop replayed with real programs of the age that is set. */
export function Loop() {
  const { run, t, age } = usePage();
  const a = run.ages[age]!;
  const exams = useMemo(() => run.tasks.map((x) => x.examples), [run]);
  const progs = useMemo(() => a.inventions.map(parse), [a]);
  const fates = useMemo(() => sift(progs, exams), [progs, exams]);
  const kept = useMemo(() => fates.flatMap((f, i) => (f === 'task' && examplesFor(progs[i]!, i + 1) ? [i] : [])), [fates, progs]);
  const [picked, setPicked] = useState<{ age: number; i: number } | null>(null);
  const chosen = picked?.age === age ? picked.i : (kept.find((i) => progs[i]!.length > 1) ?? kept[0]);
  const known = Math.round(logAt(run.log, a.compute, (p) => p.known));
  const rate = logAt(run.log, a.compute, (p) => p.rate ?? 0);

  return (
    <section className="loop wide" aria-labelledby="loop-title">
      <div className="head">
        <h2 id="loop-title">{t.loop.title}</h2>
        <p>{t.loop.intro}</p>
        <AgeSlider />
      </div>

      <ol className="moves">
        <li className="m-invent">
          <h3>{t.loop.invent}</h3>
          <p>{t.loop.inventNote(progs.length)}</p>
          <p>{t.loop.capNote(a.cap)}<Info what={t.loop.capNote(a.cap)}>{t.loop.capInfo}</Info></p>
          <ul className="inventions" data-testid="inventions">
            {progs.map((p, i) => {
              const fate = fates[i]!;
              const text = show(p);
              return (
                <li key={i} className={fate === 'task' ? 'kept' : undefined}>
                  {kept.includes(i) ? (
                    <button aria-pressed={i === chosen} onClick={() => setPicked({ age, i })}>{text}</button>
                  ) : <s>{text}</s>}
                </li>
              );
            })}
          </ul>
        </li>
        <li className="m-check">
          <h3>{t.loop.check}<Info what={t.loop.check}>{t.loop.fateInfo}</Info></h3>
          <ul className="fates">
            {FATES.map((f) => ({ f, n: fates.filter((x) => x === f).length })).filter((x) => x.n || x.f === 'task').map(({ f, n }) => (
              <li key={f} className={`f-${f}`}>
                <b>{n}</b>
                <span className="dots" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
                <span>{t.loop.fates[f]}</span>
              </li>
            ))}
          </ul>
        </li>
        {chosen === undefined ? <li className="m-solve"><p className="none">{t.loop.noneLeft}</p></li> : <OwnTask prog={progs[chosen]!} seed={chosen + 1} />}
        <li className="m-learn">
          <h3>{t.loop.learn}<Info what={t.loop.learn}>{t.loop.learnInfo}</Info></h3>
          {age === 0 ? <p>{t.loop.learnBirth}</p> : (
            <>
              <p>{t.loop.learnNote(known.toLocaleString(t.locale))}<Info what={known.toLocaleString(t.locale)}>{t.loop.knownInfo}</Info></p>
              <p>{t.loop.learnRate(rate.toLocaleString(t.locale, { style: 'percent', maximumFractionDigits: 0 }))}</p>
            </>
          )}
        </li>
      </ol>
    </section>
  );
}

function OwnTask({ prog, seed }: { prog: number[]; seed: number }) {
  const { run, t, age } = usePage();
  const reduced = useReducedMotion();
  const { solve, start } = useSolver();
  const [roll, setRoll] = useState(1);
  const play = usePlayback(solve, reduced);
  const key = show(prog);
  const examples = useMemo(() => examplesFor(parse(key), seed)!, [key, seed]);

  useEffect(() => {
    const id = setTimeout(
      () => start({ url: weightsUrl(run.ages[age]!.file), manifest: run.manifest, examples, k: TRIES, seed: roll * 77 + seed }),
      200,
    );
    return () => clearTimeout(id);
  }, [run, age, examples, roll, seed, start]);

  const seen = solve.attempts.slice(0, play.finished ? play.at + 1 : play.at);
  // The first wrong attempt that ran: the correct answer to a question nobody asked.
  const other = play.finished ? seen.find((a) => !a.fits && a.outs.every((o) => o !== null)) : undefined;

  return (
    <>
      <li className="m-solve">
        <h3>{t.loop.solve}</h3>
        <p>{t.loop.solveNote}</p>
        <ul className="examples">
          {examples.map(([x, y], i) => (
            <li key={i}><span>{showValue(x)}</span><span aria-hidden="true">→</span><span>{showValue(y)}</span></li>
          ))}
        </ul>
        {solve.state === 'error' ? (
          <p role="alert">{t.answer.error} <button className="quiet" onClick={() => setRoll((r) => r + 1)}>{t.retry}</button></p>
        ) : (
          <ol className="tries" data-testid="own-tries">
            {seen.map((a, i) => <li key={i}>{a.fits ? <b>{show(a.prog)}</b> : <s>{show(a.prog)}</s>}</li>)}
            {!play.finished && <li>{show(solve.attempts[play.at]?.prog.slice(0, play.words) ?? [])}<span className="caret" /></li>}
          </ol>
        )}
        {play.finished && (
          <p className="verdict">{t.loop.solveCount(play.solved ? 1 : 0, seen.length)} <button className="quiet" onClick={() => setRoll((r) => r + 1)}>{t.answer.again}</button></p>
        )}
      </li>
      <li className="m-relabel">
        <h3>{t.loop.relabel}</h3>
        {other ? (
          <>
            <p>{t.loop.relabelNote}</p>
            <p className="swap"><code>{show(other.prog)}</code> {t.loop.relabelFor}</p>
            <ul className="examples">
              {examples.map(([x, y], i) => (
                <li key={i}>
                  <span>{showValue(x)}</span><span aria-hidden="true">→</span>
                  <span>{!other.ok[i] && <s>{showValue(y)}</s>} <b>{showValue(other.outs[i]!)}</b></span>
                </li>
              ))}
            </ul>
          </>
        ) : <p>{play.finished ? t.loop.relabelNone : t.loop.relabelNote}</p>}
      </li>
    </>
  );
}
