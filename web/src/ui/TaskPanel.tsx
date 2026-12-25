import { useEffect, useId, useRef, useState } from 'react';
import { showValue, type Value } from '../engine/lang';
import type { Example } from '../engine/judge';
import { format, parseInput, parseOutput, type Problem } from '../data/examples';
import { SHOWN, openingTask } from '../data/derive';
import { usePage } from './context';
import { taskName } from './taskNames';

export type Choice = { kind: 'bench'; index: number } | { kind: 'own'; examples: Example[] };

type Props = { choice: Choice; examples: Example[]; onChoose: (c: Choice) => void; onTouch: () => void };

export function TaskStrip({ choice, examples, onChoose, onTouch }: Props) {
  const { t, run, lang } = usePage();
  const [open, setOpen] = useState<'pick' | 'write' | null>(null);
  const show = (which: 'pick' | 'write') => {
    onTouch();
    setOpen(which);
  };
  const choose = (c: Choice) => {
    setOpen(null);
    onChoose(c);
  };
  return (
    <div className="task">
      <div>
        <h2 data-testid="taskname">{choice.kind === 'bench' ? taskName(run.tasks[choice.index]!.name, lang) : t.task.own}</h2>
        <p className="ask">{t.task.ask}</p>
        {choice.kind === 'bench' && choice.index === openingTask(run) && <p className="ask">{t.task.easy}</p>}
      </div>
      <ul className="examples">
        {examples.map(([x, y], i) => <li key={i}>{showValue(x)} <span aria-hidden="true">→</span> <b>{showValue(y)}</b></li>)}
      </ul>
      <p className="acts">
        <button className="quiet" onClick={() => show('pick')}>{t.task.pick}</button>
        <button className="quiet" onClick={() => show('write')}>{t.task.write}</button>
      </p>
      {open && (
        <Sheet title={open === 'pick' ? t.task.pickTitle : t.task.writeTitle} onClose={() => setOpen(null)}>
          {open === 'pick' ? <Picker onPick={(index) => choose({ kind: 'bench', index })} current={choice.kind === 'bench' ? choice.index : -1} />
            : <Writer start={examples} onDone={(e) => choose({ kind: 'own', examples: e })} />}
        </Sheet>
      )}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = usePage();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="sheet">
        <header>
          <h2 id={id}>{title}</h2>
          <button className="quiet" onClick={() => ref.current?.close()}>{t.task.close}</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function Picker({ onPick, current }: { onPick: (i: number) => void; current: number }) {
  const { t, run, lang, age } = usePage();
  return (
    <>
      <p>{t.task.pickNote}</p>
      <ul className="picker">
        {run.tasks.map((task, i) => (
          <li key={task.name}>
            <button className={run.ages[age]!.tasks[i]![0] ? 'solved' : undefined} aria-current={i === current || undefined} onClick={() => onPick(i)}>
              {taskName(task.name, lang)}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Writer({ start, onDone }: { start: Example[]; onDone: (e: Example[]) => void }) {
  const { t } = usePage();
  const [rows, setRows] = useState(() => start.slice(0, SHOWN).map(([x, y]) => [format(x), format(y)] as [string, string]));
  const [tried, setTried] = useState(false);
  const id = useId();
  const parsed = rows.map(([x, y]) => [parseInput(x), parseOutput(y)] as const);
  const set = (i: number, k: 0 | 1, v: string) => setRows((r) => r.map((row, j) => (j === i ? (k ? [row[0], v] : [v, row[1]]) : row)));

  const field = (i: number, k: 0 | 1) => {
    const r = parsed[i]![k];
    const problem: Problem | null = 'problem' in r ? r.problem : null;
    const visible = problem && (tried || problem !== 'empty');
    const name = `${t.task.row(i + 1)}, ${k ? t.task.output : t.task.input}`;
    return (
      <span className="field">
        <input
          value={rows[i]![k]} aria-label={name} aria-invalid={!!visible} aria-describedby={visible ? `${id}-${i}-${k}` : undefined}
          inputMode="text" autoComplete="off" spellCheck={false} onChange={(e) => set(i, k, e.target.value)}
        />
        {visible && <small id={`${id}-${i}-${k}`}>{t.task.problems[problem]}</small>}
      </span>
    );
  };

  return (
    <form
      className="writer"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        const ok = parsed.every(([x, y]) => 'value' in x && 'value' in y);
        if (ok) onDone(parsed.map(([x, y]) => [(x as { value: number[] }).value, (y as { value: Value }).value]));
        else e.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"], input[value=""]')?.focus();
      }}
    >
      <p>{t.task.writeNote}</p>
      <div className="cols" aria-hidden="true"><span>{t.task.input}</span><span>{t.task.output}</span></div>
      {rows.map((_, i) => (
        <div className="cols" key={i}>{field(i, 0)}{field(i, 1)}</div>
      ))}
      <button className="act" type="submit">{t.task.go}</button>
    </form>
  );
}
