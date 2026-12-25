import { useEffect, useMemo, useRef, useState } from 'react';
import { SHOWN, align, bestShortcuts, detours, logAt, searchHelped } from '../data/derive';
import { parse, run as execute, show, showValue, same } from '../engine/lang';
import { AgeSlider, Info, ageText, usePage, useReducedMotion } from './context';
import type { Finished } from './Hero';
import { taskName } from './taskNames';
import type { Choice } from './TaskPanel';

/** How searching produces everything the model learns from. */
export function Loop({ finished, choice }: { finished: Finished | null; choice: Choice }) {
  const { run, t } = usePage();
  const helped = searchHelped(run);
  return (
    <section className="loop" aria-labelledby="loop-title">
      <div className="wide">
        <div className="head">
          <h2 id="loop-title">{t.loop.title}</h2>
          <p>{t.loop.intro}</p>
          {helped && <p><b>{t.loop.helped(helped)}</b></p>}
        </div>
      </div>
      <Shortcuts />
      <div className="wide pairs">
        <Detours finished={finished} choice={choice} />
        <Learn />
      </div>
    </section>
  );
}

const LISTS = [[3, 1, 2], [5, 0, 5, 8], [-2, 7, 4], [6, 6], [1, 2, 3, 4, 5], [9, -4, 0], [2, 8], [0, 1], [4, 4, 1, 7]];

function Shortcuts() {
  const { run, t } = usePage();
  const reduced = useReducedMotion();
  const list = useMemo(() => bestShortcuts(run), [run]);
  const [at, setAt] = useState(0);
  const [short, setShort] = useState(reduced);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  const box = useRef<HTMLDivElement>(null);
  const cut = list[at];

  useEffect(() => {
    if (seen || !box.current) return;
    const o = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { threshold: 0.6 });
    o.observe(box.current);
    return () => o.disconnect();
  }, [seen]);
  // Long enough to read the long version before it shrinks.
  useEffect(() => {
    if (!seen || reduced) return;
    const id = setTimeout(() => setShort(true), 1300);
    return () => clearTimeout(id);
  }, [seen, at, reduced]);

  const pieces = useMemo(() => (cut ? align(cut.before, cut.after) : []), [cut]);
  // Shown lists are only illustration: the first three on which both programs run.
  const proof = useMemo(() => {
    if (!cut) return [];
    const [a, b] = [parse(cut.before), parse(cut.after)];
    return LISTS.map((x) => ({ x, a: execute(a, x), b: execute(b, x) })).filter((r) => r.a !== null && r.b !== null).slice(0, 3);
  }, [cut]);

  if (!cut) return <p className="wide none">{t.loop.noShort}</p>;
  const visible = pieces.filter((p) => p.change !== (short ? 'drop' : 'add'));
  return (
    <div className="shears" ref={box}>
      <div className="wide">
        <div className="shearhead">
          <h3>{t.loop.short}</h3>
          <p>{t.loop.shortNote}</p>
        </div>
        <p className={short ? 'rope short' : 'rope'} data-testid="rope" aria-label={visible.map((p) => p.word).join(' ')}>
          {pieces.map((p, i) => (
            <code key={`${at}-${i}`} className={p.change} aria-hidden={!visible.includes(p)} style={{ '--w': p.word.length, '--i': i } as React.CSSProperties}><span>{p.word}</span></code>
          ))}
        </p>
        <p className="length"><b data-testid="length">{t.loop.words(visible.length)}</b> <span>{t.loop.found(at + 1, list.length, ageText(t, cut.spent, 1))}</span></p>
        <div className="shearfoot">
          <p className="acts">
            {/* Without motion the short version is there at once, so the main step is the next find. */}
            <button className="act" onClick={() => { setAt((at + 1) % list.length); setShort(reduced); }}>{t.loop.nextShort}</button>
            <button className="quiet" onClick={() => setShort(!short)}>{short ? t.loop.showLong : t.loop.cut}</button>
          </p>
          {proof.length > 0 && proof.every((r) => same(r.a, r.b)) && (
            <div className="proof">
              <p>{t.loop.proof}<Info what={t.loop.proof}>{t.loop.proofInfo}</Info></p>
              <ul>{proof.map((r) => <li key={showValue(r.x)}><code>{showValue(r.x)} → {showValue(r.a)}</code></li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Detours({ finished, choice }: { finished: Finished | null; choice: Choice }) {
  const { run, t, lang } = usePage();
  const list = useMemo(() => (finished ? detours(finished.opened, finished.examples, SHOWN) : []), [finished]);
  const task = choice.kind === 'bench' ? taskName(run.tasks[choice.index]!.name, lang) : t.task.own;
  const x = finished?.examples[0]?.[0];
  return (
    <div className="detours">
      <h3>{t.loop.detour}</h3>
      {finished && !list.length ? <p>{t.loop.detourNone}</p> : (
        <>
          <p>{t.loop.detourNote(task)}</p>
          <ul data-testid="detours">
            {x && list.map((d) => (
              <li key={show(d.prog)}>
                <code className="tag">{show(d.prog)}</code>
                <span>{t.loop.detourFor}</span>
                <code>{showValue(x)} → {showValue(d.outs[0]!)}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Learn() {
  const { run, t, age } = usePage();
  const { spent, known } = run.ages[age]!;
  const born = age === 0; // the first log entry already belongs to the first round
  const shortened = born ? 0 : Math.round(logAt(run.log, spent, (p) => p.shortened));
  const len = born ? null : logAt(run.log, spent, (p) => p.mean_len);
  return (
    <div className="learn">
      <h3>{t.loop.learn}</h3>
      <p>{t.loop.learnNote}</p>
      <AgeSlider />
      <dl data-testid="learnstats">
        <div><dt>{t.loop.stats.known}<Info what={t.loop.stats.known}>{t.loop.knownInfo}</Info></dt><dd>{t.n(known)}</dd></div>
        <div><dt>{t.loop.stats.shortened}<Info what={t.loop.stats.shortened}>{t.loop.shortenedInfo}</Info></dt><dd>{t.n(shortened)}</dd></div>
        <div><dt>{t.loop.stats.len}<Info what={t.loop.stats.len}>{t.loop.lenInfo}</Info></dt><dd>{len === null ? '–' : t.n(len, 1)}</dd></div>
      </dl>
    </div>
  );
}
