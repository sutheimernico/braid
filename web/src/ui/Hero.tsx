import { useCallback, useEffect, useMemo, useState } from 'react';
import { SHOWN, worked } from '../data/derive';
import { useSolver } from '../engine/useSolver';
import { Answer } from './Answer';
import { usePage, useReducedMotion } from './context';
import { Landscape, StrandLegend } from './Landscape';
import { TaskPanel, type Choice } from './TaskPanel';
import { usePlayback } from './usePlayback';

export const weightsUrl = (file: string) => new URL(`data/${file}`, document.baseURI).href;

type Props = { choice: Choice; onChoose: (c: Choice) => void };

export function Hero({ choice, onChoose }: Props) {
  const { run, t, age, setAge } = usePage();
  const title = worked(run) ? t.title : t.titleTry;
  const reduced = useReducedMotion();
  const { solve, start, warm } = useSolver();
  const play = usePlayback(solve, reduced);
  const [seed, setSeed] = useState(1);
  const last = run.ages.length - 1;

  const all = choice.kind === 'bench' ? run.tasks[choice.index]!.examples : choice.examples;
  const examples = useMemo(() => all.slice(0, SHOWN), [all]);
  const hidden = useMemo(() => all.slice(SHOWN), [all]);

  const go = useCallback(() => {
    const a = run.ages[age]!;
    start({ url: weightsUrl(a.file), manifest: run.manifest, examples, k: run.k, seed: seed * 1000 + age });
  }, [run, age, examples, seed, start]);
  useEffect(() => {
    const id = setTimeout(go, 90); // while dragging, only the age you stop at is computed
    return () => clearTimeout(id);
  }, [go]);

  // Growing up by itself: birth, two stops on the way, the end. Any touch ends it.
  const stops = useMemo(() => [...new Set([0, Math.round(last * 0.35), Math.round(last * 0.65), last])], [last]);
  const [auto, setAuto] = useState(!reduced);
  const stop = useCallback(() => setAuto(false), []);
  useEffect(() => {
    if (auto) warm(stops.map((i) => weightsUrl(run.ages[i]!.file)));
  }, [auto, stops, run, warm]);
  const nextStop = stops.find((i) => i > age);
  const ready = solve.attempts.length > 0;
  useEffect(() => {
    if (!auto || !ready) return;
    if (nextStop === undefined) {
      setAuto(false);
      return;
    }
    const id = setTimeout(() => setAge(nextStop), play.finished ? 700 : 2300);
    return () => clearTimeout(id);
  }, [auto, ready, nextStop, play.finished, setAge]);

  const cur = solve.attempts[play.at];
  const judged = cur && play.words >= cur.prog.length ? cur : undefined;

  return (
    <section className="hero" aria-label={title}>
      <div className="sky">
        <div className="wide lead">
          <h1>{title}</h1>
          <p>{t.sub}</p>
        </div>
        <Landscape onTouch={stop} />
      </div>
      <div className="bog">
        <div className="wide under">
          <p className="hint">{t.hero.sliderHint}</p>
          <button
            className="quiet"
            onClick={() => {
              if (!auto) {
                setAge(0);
                setSeed((s) => s + 1);
              }
              setAuto(!auto);
            }}
          >
            {auto ? t.hero.pause : t.hero.play}
          </button>
          <StrandLegend />
        </div>
        <div className="wide work">
          <TaskPanel
            choice={choice} examples={examples} attempt={judged} onTouch={stop}
            onChoose={(c) => { stop(); onChoose(c); }}
          />
          <Answer
            solve={solve} play={play} examples={examples} hidden={hidden} onRetry={go} onTouch={stop}
            onAgain={() => { stop(); setSeed((s) => s + 1); }}
            onOlder={age < last ? () => { stop(); setAge(age + 1); } : null}
          />
        </div>
      </div>
    </section>
  );
}
