import { useMemo, useState } from 'react';
import { WORDS, showValue, trace, type Value } from '../engine/lang';
import type { Example } from '../engine/judge';
import type { Opened } from '../engine/search';
import { Info, usePage } from './context';

type Props = {
  opened: Opened[];
  /** places the race has shown so far; the panel follows along until somebody steps through */
  shown: number; found: number[] | null; examples: Example[]; onTouch: () => void;
};
type View = { prog: number[]; stacks: Value[][]; probs: number[] | null; next: number | null; end: boolean };

/** One look of the model: the stacks of all four examples, the goal, and its rating of the 41 words. */
export function Look({ opened, shown, found, examples, onTouch }: Props) {
  const { t } = usePage();
  const [at, setAt] = useState<{ of: Opened[]; all: boolean; i: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const mine = at && at.of === opened ? at : null;
  const all = !found || !!mine?.all;

  const path = useMemo<View[]>(() => {
    if (!found) return [];
    const steps = examples.map(([x]) => trace(found, x));
    return Array.from({ length: found.length + 1 }, (_, i) => {
      const prog = found.slice(0, i);
      const place = opened.find((o) => o.prog.length === i && o.prog.every((w, k) => w === prog[k]));
      return {
        prog, stacks: examples.map(([x], e) => (i ? steps[e]![i - 1]!.stack! : [x])),
        probs: place?.probs ?? null, next: found[i] ?? null, end: i === found.length,
      };
    });
  }, [found, opened, examples]);

  const count = all ? shown : path.length;
  const i = Math.min(count - 1, mine ? mine.i : all ? shown - 1 : 0);
  const place = opened[i];
  const view: View | undefined = all ? place && { ...place, next: place.hit, end: false } : path[i];
  const go = (d: number) => {
    onTouch();
    setAt({ of: opened, all, i: Math.max(0, Math.min(count - 1, i + d)) });
  };

  const best = view?.probs ? view.probs.indexOf(Math.max(...view.probs)) : null;
  const say = hover ?? view?.next ?? best;
  const percent = (p: number) => (p < 0.01 ? t.look.under((0.01).toLocaleString(t.locale, { style: 'percent' })) : p.toLocaleString(t.locale, { style: 'percent', maximumFractionDigits: 0 }));
  const last = view?.prog[view.prog.length - 1];

  return (
    <div
      className="look" role="group" aria-label={t.look.title}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) go(d);
      }}
    >
      <header>
        <h2>{t.look.title}<Info what={t.look.title}>{t.look.info}</Info></h2>
        {found && (
          <div className="switch" role="group" aria-label={t.look.mode}>
            <button aria-pressed={!all} onClick={() => { onTouch(); setAt({ of: opened, all: false, i: 0 }); }}>{t.look.path}</button>
            <button aria-pressed={all} onClick={() => { onTouch(); setAt({ of: opened, all: true, i: 0 }); }}>{t.look.all}</button>
          </div>
        )}
      </header>
      {!view ? <p className="wait">{t.look.wait}</p> : (
        <div className="lookgrid">
          <div className="sees">
            <p className="tape" data-testid="tape">
              {(all ? view.prog : found!).map((w, k) => (
                <span key={k} className={k === view.prog.length - 1 ? 'on' : k < view.prog.length ? 'past' : undefined}>{WORDS[w]}</span>
              ))}
              {all && <span className="caret" aria-hidden="true" />}
            </p>
            <p className="did" aria-live={mine ? 'polite' : 'off'}>{view.end ? t.look.done : last === undefined ? t.look.begin : t.look.did(WORDS[last]!, t.words[WORDS[last]!])}</p>
            <table>
              <thead><tr><th scope="col">{t.look.stack}</th><th scope="col">{t.look.goal}</th></tr></thead>
              <tbody data-testid="stacks">
                {view.stacks.map((s, e) => (
                  <tr key={e} className={view.end ? 'ok' : undefined}>
                    <td>{s.length ? s.map((v, k) => <code key={`${k}${showValue(v)}`}>{showValue(v)}</code>) : <em>{t.look.empty}</em>}</td>
                    <td><code>{showValue(examples[e]![1])}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="acts">
              <button className="act" aria-disabled={i >= count - 1} onClick={() => go(1)}>{t.look.next}</button>
              <button className="quiet" aria-disabled={i <= 0} onClick={() => go(-1)}>{t.look.prev}</button>
              <span className="where" data-testid="where">{all ? t.look.place(i + 1, count) : t.look.step(i, path.length - 1)}</span>
            </p>
          </div>
          <div className={view.end ? 'board off' : 'board'}>
            <h3>{t.look.board}<Info what={t.look.board}>{t.look.boardInfo}</Info></h3>
            <ul onMouseLeave={() => setHover(null)}>
              {WORDS.map((w, k) => {
                const p = view.end ? 0 : (view.probs?.[k] ?? 0);
                return (
                  <li
                    key={w} className={k === view.next ? 'chosen' : undefined} onMouseEnter={() => setHover(k)} data-strong={p > 0.16 || undefined}
                    // Square root: newborn, all 41 fields sit near 2 % and must still be visible.
                    style={{ '--p': Math.sqrt(p).toFixed(3) } as React.CSSProperties}
                  >
                    {w}
                  </li>
                );
              })}
            </ul>
            <p className="say">{!view.end && say !== null && view.probs ? t.look.rates(WORDS[say]!, percent(view.probs[say]!), t.words[WORDS[say]!]) : ''}</p>
          </div>
        </div>
      )}
    </div>
  );
}
