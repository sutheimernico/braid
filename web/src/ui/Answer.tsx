import { useEffect, useRef, useState } from 'react';
import { WORDS, show, showValue, trace, type Word } from '../engine/lang';
import { judge, type Attempt, type Example } from '../engine/solve';
import { END } from '../engine/tokens';
import type { Solve } from '../engine/useSolver';
import { Info, usePage } from './context';
import type { Playback } from './usePlayback';

type Props = {
  solve: Solve; play: Playback; examples: Example[]; hidden: Example[];
  onRetry: () => void; onAgain: () => void; onOlder: (() => void) | null; onTouch: () => void;
};

const percent = (p: number, locale: string) =>
  p > 0 && p < 0.01 ? '< 1 %' : p.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 });

export function Answer({ solve, play, examples, hidden, onRetry, onAgain, onOlder, onTouch }: Props) {
  const { t, run } = usePage();
  const [picked, setPicked] = useState<{ run: number; attempt: number; word: number } | null>(null);
  const [stepping, setStepping] = useState<{ run: number; attempt: number } | null>(null);
  const step = stepping?.run === solve.run ? stepping : null;
  const pick = picked?.run === solve.run && !step ? picked : null;
  const at = step?.attempt ?? play.at;
  const cur = solve.attempts[at];
  const written = step ? (cur?.prog.length ?? 0) : play.words;
  const complete = !!cur && written >= cur.prog.length;

  if (solve.state === 'error')
    return (
      <div className="answer" role="alert">
        <p className="verdict">{t.answer.error}</p>
        <button className="act" onClick={onRetry}>{t.retry}</button>
      </div>
    );

  const word = pick ? pick.word : Math.max(0, written - 1);
  const hiddenOk = play.solved && cur ? judge(cur.prog, hidden).ok.filter(Boolean).length : 0;
  const openStepper = (attempt: number) => {
    onTouch();
    setStepping({ run: solve.run, attempt });
  };

  return (
    <div className="answer">
      <div className={step ? 'now stepping' : 'now'}>
        <p className="count">
          {cur ? t.answer.attempt(at + 1, run.k) : solve.state === 'loading' || solve.state === 'idle' ? t.answer.loading : t.answer.attempt(1, run.k)}
          {cur && <Info what={t.answer.attempt(at + 1, run.k)}>{t.answer.attemptInfo}</Info>}
        </p>
        {!step && <p className={`program${complete ? (cur.fits ? ' hit' : ' miss') : ''}`} data-testid="program" aria-label={cur ? show(cur.prog.slice(0, written)) : undefined}>
          {cur?.prog.slice(0, written).map((w, i) => (
            <button
              key={i} type="button" className={!step && i === word && (pick || !complete) ? 'on' : undefined}
              onClick={() => {
                onTouch();
                setStepping(null);
                setPicked({ run: solve.run, attempt: at, word: i });
              }}
            >
              {WORDS[w]}
            </button>
          ))}
          {!complete && <span className="caret" aria-hidden="true" />}
        </p>}
        <div className="verdict" aria-live="polite">
          {play.finished && !step && (play.solved ? (
            <>
              <p><b>{t.answer.fits}</b>{hidden.length > 0 && <> {t.answer.hidden(hiddenOk, hidden.length)}</>}</p>
              <p className="acts">
                <button className="act" onClick={() => openStepper(play.at)}>{t.answer.steps}</button>
                <button className="quiet" onClick={onAgain}>{t.answer.again}</button>
              </p>
            </>
          ) : (
            <>
              <p><b>{t.answer.none(solve.attempts.length)}</b></p>
              <p className="acts">
                {onOlder && <button className="act" onClick={onOlder}>{t.answer.older}</button>}
                <button className={onOlder ? 'quiet' : 'act'} onClick={onAgain}>{t.answer.again}</button>
              </p>
            </>
          ))}
        </div>
      </div>
      {step && cur ? (
        <Stepper key={`${step.run}-${step.attempt}`} prog={cur.prog} examples={examples} onClose={() => setStepping(null)} />
      ) : (
        <Board attempt={cur} word={cur && written > 0 ? word : -1} />
      )}
      <History solve={solve} upTo={play.finished ? play.at + 1 : play.at} onOpen={openStepper} active={step?.attempt ?? null} />
    </div>
  );
}

function Board({ attempt, word }: { attempt: Attempt | undefined; word: number }) {
  const { t } = usePage();
  const [hover, setHover] = useState<number | null>(null);
  const probs = word >= 0 ? attempt?.probs[word] : undefined;
  const chosen = word >= 0 ? attempt?.prog[word] : undefined;
  const say = hover ?? chosen;
  return (
    <div className="board">
      <h3>{t.answer.board}<Info what={t.answer.board}>{t.answer.boardInfo}</Info></h3>
      <ul onMouseLeave={() => setHover(null)}>
        {[...WORDS, t.answer.end].map((w, i) => {
          const p = probs?.[i] ?? 0;
          return (
            <li
              key={i} className={i === chosen ? 'chosen' : undefined} onMouseEnter={() => setHover(i)}
              // Square root: at birth all 42 fields sit near 2 % and must still be visible.
              style={{ '--p': Math.sqrt(p).toFixed(3) } as React.CSSProperties} data-strong={p > 0.16 || undefined}
            >
              {w}
            </li>
          );
        })}
      </ul>
      <p className="say">
        {say === undefined || !probs ? t.answer.boardHint : (
          <>
            {t.answer.chance(say === END ? t.answer.end : WORDS[say]!, percent(probs[say]!, t.locale))}
            {say !== END && <>: {t.words[WORDS[say] as Word]}</>}
          </>
        )}
      </p>
    </div>
  );
}

function History({ solve, upTo, onOpen, active }: { solve: Solve; upTo: number; onOpen: (i: number) => void; active: number | null }) {
  const { t } = usePage();
  const list = solve.attempts.slice(0, upTo);
  return (
    <div className="history">
      <h3>{t.answer.history}</h3>
      <ol reversed data-testid="history">
        {list.map((a, i) => ({ a, i })).reverse().map(({ a, i }) => (
          <li key={i}>
            <button type="button" aria-pressed={active === i} onClick={() => onOpen(i)}>
              {a.fits ? <b>{show(a.prog)}</b> : <s>{show(a.prog)}</s>}
              <small>{a.fits ? '4 / 4' : a.outs.every((o) => o === null) ? t.answer.crash : t.answer.wrong(a.ok.filter(Boolean).length)}</small>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Stepper({ prog, examples, onClose }: { prog: number[]; examples: Example[]; onClose: () => void }) {
  const { t } = usePage();
  const [row, setRow] = useState(0);
  const [i, setI] = useState(0); // words executed so far
  const box = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    next.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  const [x, want] = examples[row]!;
  const steps = trace(prog, x);
  const failed = i > 0 && steps[i - 1]?.stack === null;
  const stack = i === 0 ? [x] : (steps[i - 1]?.stack ?? steps[i - 2]?.stack ?? [x]);
  const end = failed || i >= prog.length;
  const word = i > 0 ? WORDS[prog[i - 1]!]! : null;
  const got = judge(prog, [[x, want]]);
  const move = (d: number) => setI((v) => Math.max(0, Math.min(steps.length, v + d)));

  return (
    <div
      ref={box} className="stepper" role="group" aria-label={t.answer.steps}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1);
        else if (e.key === 'ArrowLeft') move(-1);
        else if (e.key === 'Escape') onClose();
      }}
    >
      <div className="rows" role="group" aria-label={t.task.heading}>
        {examples.map((e, k) => (
          <button key={k} type="button" aria-pressed={k === row} aria-label={t.task.row(k + 1)} onClick={() => { setRow(k); setI(0); }}>
            {showValue(e[0])}
          </button>
        ))}
      </div>
      <p className="tape">
        {prog.map((w, k) => <span key={k} className={k === i - 1 ? 'on' : k < i ? 'past' : undefined}>{WORDS[w]}</span>)}
      </p>
      <div className="machine">
        <ol className="stack" aria-label={t.answer.stack} data-testid="stack">
          {stack.map((v, k) => (
            <li key={`${k}-${showValue(v)}`} className={failed && k === stack.length - 1 ? 'bad' : undefined}>{showValue(v)}</li>
          ))}
        </ol>
        <p className="explain" aria-live="polite">
          {word === null ? t.answer.start : <><b>{word}</b> {t.words[word]}.</>}
          {failed && <> {t.answer.fail}</>}
          {!failed && end && <> {stack.length !== 1 ? t.answer.left : got.outs[0] === null ? t.answer.tooBig : got.fits ? t.answer.result : `${showValue(got.outs[0]!)} ≠ ${showValue(want)}`}</>}
        </p>
      </div>
      <p className="acts">
        <button ref={next} className="act" aria-disabled={end} onClick={() => move(1)}>{t.answer.next}</button>
        <button className="quiet" aria-disabled={i === 0} onClick={() => move(-1)}>{t.answer.prev}</button>
        <button className="quiet" onClick={onClose}>{t.answer.back}</button>
      </p>
    </div>
  );
}
