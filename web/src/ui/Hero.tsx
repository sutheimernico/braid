import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SHOWN, openingTask, outcome, raceResult, worked, type Outcome } from '../data/derive';
import type { Example } from '../engine/judge';
import { WORDS } from '../engine/lang';
import { foundBy, type Opened } from '../engine/search';
import { useSearch, type Search } from '../engine/useSearch';
import { Info, ageText, usePage, useReducedMotion } from './context';
import { Landscape, StrandLegend } from './Landscape';
import { Look } from './Look';
import { Loom } from './Loom';
import { TaskStrip, type Choice } from './TaskPanel';
import { useRace, type Lane as Progress } from './useRace';

const weightsUrl = (file: string) => new URL(`data/${file}`, document.baseURI).href;
const LONGER = 500;

export type Finished = { opened: Opened[]; examples: Example[] };
type Props = { choice: Choice; onChoose: (c: Choice) => void; onFinished: (f: Finished) => void };

export function Hero({ choice, onChoose, onFinished }: Props) {
  const { run, t, age, setAge } = usePage();
  const title = worked(run) ? t.title : t.titleTry;
  const reduced = useReducedMotion();
  const { search: model, start, warm } = useSearch();
  const { search: blind, start: startBlind } = useSearch();
  const [replay, setReplay] = useState(0);
  const [longer, setLonger] = useState<Choice | null>(null);
  const last = run.ages.length - 1;
  const limit = longer === choice ? LONGER : run.opened;
  const far = Math.max(...Object.keys(run.blind).map(Number), run.opened);

  const all = choice.kind === 'bench' ? run.tasks[choice.index]!.examples : choice.examples;
  const examples = useMemo(() => all.slice(0, SHOWN), [all]);
  const hidden = useMemo(() => all.slice(SHOWN), [all]);

  const go = useCallback(
    () => start({ model: { url: weightsUrl(run.ages[age]!.file), manifest: run.manifest }, examples, limit }),
    [run, age, examples, limit, start],
  );
  useEffect(() => {
    const id = setTimeout(go, 90); // while dragging, only the age you stop at is computed
    return () => clearTimeout(id);
  }, [go]);
  // Blind search does not depend on the age, so it runs once per task.
  const goBlind = useCallback(() => startBlind({ model: null, examples, limit: far }), [startBlind, examples, far]);
  useEffect(goBlind, [goBlind]);

  const race = useRace(model, blind, replay, reduced);
  const found = useMemo(() => (model.state === 'done' ? foundBy(model.opened) : null), [model]);
  const foundBlind = useMemo(() => (blind.state === 'done' ? foundBy(blind.opened) : null), [blind]);
  const ends = { model: outcome(found, hidden), blind: outcome(foundBlind, hidden) };
  const steps = Math.max(3, longest(model), longest(blind));

  useEffect(() => {
    if (model.state === 'done') onFinished({ opened: model.opened, examples });
    // `examples` belongs to the request that produced `model`; a new task resets it to loading first.
  }, [model, examples, onFinished]);

  // Growing up by itself, from birth straight to the end: the contrast is the point. Any touch ends it.
  const stops = useMemo(() => [...new Set([0, last])], [last]);
  const [auto, setAuto] = useState(!reduced);
  const stop = useCallback(() => setAuto(false), []);
  useEffect(() => {
    if (auto) warm(stops.map((i) => weightsUrl(run.ages[i]!.file)));
  }, [auto, stops, run, warm]);
  const touched = useRef(false); // a sheet was opened while the page was playing by itself
  const nextStop = stops.find((i) => i > age);
  useEffect(() => {
    if (!auto || !race.model.done) return;
    if (nextStop === undefined) {
      setAuto(false);
      return;
    }
    const id = setTimeout(() => setAge(nextStop), 900);
    return () => clearTimeout(id);
  }, [auto, race.model.done, nextStop, setAge]);

  const over = race.model.done && race.blind.done;
  const result = over ? raceResult({ outcome: ends.model, opened: model.opened.length }, { outcome: ends.blind, opened: blind.opened.length }) : null;

  // The opening task is one the model is good at; next to its result stands what holds for all tasks.
  const opening = choice.kind === 'bench' && choice.index === openingTask(run);
  const average = run.blind[String(run.opened)]?.solved;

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
        <div className="wide stage">
          <TaskStrip
            choice={choice} examples={examples} onTouch={() => { touched.current ||= auto; stop(); }}
            onChoose={(c) => {
              // Whoever picks a task during the playback wants to see it solved, not a newborn's attempt.
              if (touched.current) setAge(last);
              touched.current = false;
              onChoose(c);
            }}
          />
          <div className="race">
            <Lane
              who="model" name={t.race.model} note={ageText(t, run.ages[age]!.spent, age)} search={model} progress={race.model} found={found} end={ends.model}
              hidden={hidden.length} steps={steps} error={t.race.error} onRetry={go}
            />
            <Lane
              who="blind" name={t.race.blind} search={blind} progress={race.blind} found={foundBlind} end={ends.blind}
              hidden={hidden.length} steps={steps} error={t.race.blindError} onRetry={goBlind}
            />
          </div>
          <div className="finish">
            <div aria-live="polite">
              <p className="verdict" data-testid="verdict">{result ? t.race.result(result, age === 0) : ''}</p>
              {opening && average !== undefined && (result?.id === 'less' || result?.id === 'onlyModel') && (
                <p className="average" data-testid="average">{t.race.average(run.ages[age]!.solved, average, run.opened)}</p>
              )}
            </div>
            <p className="acts">
              {race.model.done && !found && age < last && <button className="act" onClick={() => { stop(); setAge(last); }}>{t.race.older}</button>}
              {race.model.done && !found && limit < LONGER && age === last && <button className="act" onClick={() => { stop(); setLonger(choice); }}>{t.race.longer(LONGER)}</button>}
              <button className="quiet" onClick={() => { stop(); setReplay((r) => r + 1); }}>{t.race.again}</button>
              <button
                className="quiet"
                onClick={() => {
                  touched.current = false;
                  if (!auto) {
                    setAge(0);
                    setReplay((r) => r + 1);
                  }
                  setAuto(!auto);
                }}
              >
                {auto ? t.hero.pause : t.hero.play}
              </button>
            </p>
          </div>
          <Look opened={model.opened} shown={race.model.shown} found={race.model.done ? found : null} examples={examples} onTouch={stop} />
          <StrandLegend />
        </div>
      </div>
    </section>
  );
}

const longest = (s: Search) => s.opened.reduce((m, o) => Math.max(m, o.prog.length + (o.hit === null ? 0 : 1)), 0);

type LaneProps = {
  who: 'model' | 'blind'; name: string; note?: string; search: Search; progress: Progress; found: number[] | null; end: Outcome;
  hidden: number; steps: number; error: string; onRetry: () => void;
};

function Lane({ who, name, note, search, progress, found, end, hidden, steps, error, onRetry }: LaneProps) {
  const { t } = usePage();
  const { shown, done } = progress;
  const won = done ? found : null;
  return (
    <div className={`lane ${who}`}>
      <header>
        <h3>{name}<Info what={name}>{t.race.loomInfo}</Info>{note && <small>{note}</small>}</h3>
        <p className="places"><b data-testid={`count-${who}`}>{t.n(shown)}</b> <span>{t.race.places(shown)}<Info what={t.race.places(shown)}>{t.race.placesInfo}</Info></span></p>
      </header>
      {search.state === 'error' ? (
        <div className="broken" role="alert"><p>{error}</p><button className="act" onClick={onRetry}>{t.retry}</button></div>
      ) : (
        <>
          <Loom who={who} opened={search.opened} shown={shown} found={won} steps={steps} height={228} label={t.race.loom(name, shown, won && won.map((w) => WORDS[w]).join(' '))} />
          <div className="ending" data-testid={`end-${who}`}>
            {won ? (
              <>
                <p className="program">{won.map((w, i) => <code key={i}>{WORDS[w]}</code>)}</p>
                <p className={end === 'fluke' ? 'fluke' : undefined}>{end === 'right' ? t.race.right(hidden) : end === 'fluke' ? t.race.fluke : t.race.fits}</p>
              </>
            ) : (
              <p>{done ? t.race.none(shown) : shown ? t.race.searching : who === 'model' ? t.race.loading : t.race.waiting}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
