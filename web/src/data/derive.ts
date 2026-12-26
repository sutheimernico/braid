/** Everything the page claims about results is computed here from run.json, never written by hand. */
import { judge, type Example } from '../engine/judge';
import { run as execute, same, type Value } from '../engine/lang';
import type { Opened } from '../engine/search';
import type { ArmRun, LogPoint, Run, Shortcut } from './types';

export type Range = { min: number; max: number; mean: number; n: number };
/** ahead/behind: the runs do not overlap. open: they do, or there are too few. */
export type Verdict = 'ahead' | 'behind' | 'open';

export const SHOWN = 4;
export const OWN = 'braid';
export const CONTROL = 'nosearch';

export function range(values: number[]): Range {
  return {
    min: Math.min(...values), max: Math.max(...values), n: values.length,
    mean: values.reduce((a, b) => a + b, 0) / values.length,
  };
}

export const finals = (runs: ArmRun[]): Range => range(runs.map((r) => r.curve[r.curve.length - 1]![1]));

export function compare(a: Range, b: Range): Verdict {
  if (a.n < 2 || b.n < 2) return 'open';
  if (a.min > b.max) return 'ahead';
  if (b.min > a.max) return 'behind';
  return 'open';
}

/** The blind search levels, smallest budget first. */
export const blindLevels = (run: Run): { opened: number; solved: number }[] =>
  Object.entries(run.blind).map(([k, v]) => ({ opened: Number(k), solved: v.solved })).sort((a, b) => a.opened - b.opened);

export type Finding =
  | { id: 'blind'; own: Range; blind: number; verdict: Verdict }
  /** goals set before the runs: more than blind search with `factor` times the work, in every run */
  | { id: 'goal'; own: Range; blind: number; opened: number; factor: number; verdict: Verdict }
  | { id: 'arm'; arm: string; own: Range; other: Range; verdict: Verdict };

export function findings(run: Run): Finding[] {
  const mine = run.arms[OWN];
  if (!mine?.length) return [];
  const own = finals(mine);
  const out: Finding[] = [];
  for (const { opened, solved: blind } of blindLevels(run)) {
    if (opened === run.opened) {
      out.push({ id: 'blind', own, blind, verdict: own.max <= blind ? 'behind' : own.n > 1 && own.min > blind ? 'ahead' : 'open' });
    } else if (opened > run.opened) {
      const verdict = own.min <= blind ? 'behind' : own.n > 1 ? 'ahead' : 'open';
      out.push({ id: 'goal', own, blind, opened, factor: opened / run.opened, verdict });
    }
  }
  for (const [arm, runs] of Object.entries(run.arms)) {
    if (arm === OWN || !runs.length) continue;
    const other = finals(runs);
    out.push({ id: 'arm', arm, own, other, verdict: compare(own, other) });
  }
  return out;
}

/** Did learning from its own search help? Null while the control run is missing. */
export const searchHelped = (run: Run): Verdict | null =>
  findings(run).find((f) => f.id === 'arm' && f.arm === CONTROL)?.verdict ?? null;

/** "Learns to program" may stand in the headline when every run beats blind search at equal work. */
export const worked = (run: Run): boolean => findings(run).some((f) => f.id === 'blind' && f.verdict === 'ahead');

export type Goals = { total: number; met: number; missed: number; narrow: number };
/** The goals set before the runs. Narrow: missed, although at least one run clears it. The rest is undecided. */
export function goals(run: Run): Goals {
  const set = findings(run).flatMap((f) => {
    if (f.id === 'goal') return [{ met: f.verdict === 'ahead', missed: f.verdict === 'behind', cleared: f.own.max > f.blind }];
    if (f.id !== 'arm' || f.arm !== CONTROL) return [];
    const few = f.own.n < 2 || f.other.n < 2;
    return [{ met: f.verdict === 'ahead', missed: f.verdict !== 'ahead' && !few, cleared: f.own.max > f.other.max }];
  });
  return {
    total: set.length, met: set.filter((g) => g.met).length, missed: set.filter((g) => g.missed).length,
    narrow: set.filter((g) => g.missed && g.cleared).length,
  };
}

export type AskGoals = { random: boolean; blind: boolean; examples: boolean; bar: number };
/** The three goals registered for asking back: one chosen question, judged on every run of the full loop. */
export function askGoals(run: Run): AskGoals {
  const mine = run.ask?.arms[OWN] ?? [];
  const every = (f: (r: (typeof mine)[number]) => boolean) => mine.length > 0 && mine.every(f);
  const bar = Math.max(0, ...(run.arms[OWN] ?? []).map((r) => r.eight?.[String(run.ask?.opened)]?.solved ?? 0));
  return {
    random: every((r) => r.chosen[1]! > r.random[1]!), blind: every((r) => r.chosen[1]! > run.ask!.blind.chosen[1]!),
    examples: every((r) => r.chosen[1]! > bar), bar,
  };
}

export type Shown = 4 | 8;
export type Level = { opened: number; own: Range; blind: number; verdict: Verdict };
/** Model against blind search with the same work on both sides, for every budget measured on both. */
export function levels(run: Run, shown: Shown): Level[] {
  const blind = (shown === 8 ? run.blind_eight : run.blind) ?? {};
  const mine = (run.arms[OWN] ?? []).map((r) => (shown === 8 ? r.eight : r.budgets) ?? {});
  return Object.entries(blind)
    .map(([k, b]) => ({ k, b: b.solved, v: mine.flatMap((m) => m[k]?.solved ?? []) }))
    .filter(({ v }) => v.length > 0 && v.length === mine.length)
    .map(({ k, b, v }): Level => {
      const own = range(v);
      return { opened: Number(k), own, blind: b, verdict: own.min > b ? 'ahead' : own.max < b ? 'behind' : 'open' };
    })
    .sort((a, b) => a.opened - b.opened);
}

/**
 * The opening task: solved at the end and not at birth, out of reach for the small blind budgets,
 * with an answer of three words or more that the finished model finds quickly.
 */
export function openingTask(run: Run): number {
  const last = run.ages[run.ages.length - 1]!;
  const levels = blindLevels(run);
  let best = 0;
  let score = -Infinity;
  run.tasks.forEach((_, i) => {
    const [right, , opened, prog] = last.tasks[i]!;
    if (!right) return;
    const hard = levels.filter((l) => !run.blind[String(l.opened)]!.tasks[i]).length;
    const found = levels.some((l) => run.blind[String(l.opened)]!.tasks[i]);
    const words = prog?.split(' ').length ?? 0;
    // A blind search that does arrive makes the better race than one that never does.
    const s = hard * 20 + (found ? 15 : 0) + Math.min(words, 4) * 4 - opened / 2 - (run.ages[0]!.tasks[i]![0] ? 30 : 0);
    if (s > score) [best, score] = [i, s];
  });
  return best;
}

/** How a finished search ended. `fluke`: fits the shown examples, fails on hidden ones. */
export type Outcome = 'right' | 'fits' | 'fluke' | 'none';
export function outcome(prog: number[] | null, hidden: Example[]): Outcome {
  if (!prog) return 'none';
  if (!hidden.length) return 'fits';
  return judge(prog, hidden).fits ? 'right' : 'fluke';
}

export type Side = { outcome: Outcome; opened: number };
export type RaceResult =
  | { id: 'less' | 'more'; model: number; blind: number; factor: number }
  | { id: 'equal' | 'neither'; model: number; blind: number }
  | { id: 'onlyModel' | 'onlyBlind'; model: number; blind: number };

/** Who needed less work. An answer that fails on hidden examples does not count as arriving. */
export function raceResult(model: Side, blind: Side): RaceResult {
  const ok = (s: Side) => s.outcome === 'right' || s.outcome === 'fits';
  const n = { model: model.opened, blind: blind.opened };
  if (ok(model) && ok(blind)) {
    if (n.model === n.blind) return { id: 'equal', ...n };
    return n.model < n.blind ? { id: 'less', ...n, factor: n.blind / n.model } : { id: 'more', ...n, factor: n.model / n.blind };
  }
  return { id: ok(model) ? 'onlyModel' : ok(blind) ? 'onlyBlind' : 'neither', ...n };
}

/** Paths of a search that end in one value: the answer to a question nobody asked. */
export type Detour = { prog: number[]; outs: Value[] };
export function detours(opened: Opened[], examples: Example[], max: number): Detour[] {
  const byAnswer = new Map<string, Detour>();
  for (const o of opened)
    for (const w of o.fresh) {
      const prog = [...o.prog, w];
      const outs = examples.map(([x]) => execute(prog, x));
      if (outs.some((v) => v === null)) continue;
      if (outs.every((v) => same(v, outs[0]!)) || outs.every((v, i) => same(v, examples[i]![0]))) continue;
      const key = JSON.stringify(outs);
      if (!byAnswer.has(key)) byAnswer.set(key, { prog, outs: outs as Value[] });
    }
  // The longest ones are the interesting ones; the sort keeps the order of discovery otherwise.
  return [...byAnswer.values()].sort((a, b) => b.prog.length - a.prog.length).slice(0, max);
}

/** Largest savings first. */
export const bestShortcuts = (run: Run): Shortcut[] => {
  const gain = (s: Shortcut) => s.before.split(' ').length - s.after.split(' ').length;
  return [...run.shortcuts].sort((a, b) => gain(b) - gain(a) || a.spent - b.spent);
};

export type Piece = { word: string; change: 'keep' | 'drop' | 'add' };
/** The two programs as one row of words: what stays (longest common subsequence), goes and comes. */
export function align(before: string, after: string): Piece[] {
  const a = before.split(' ');
  const b = after.split(' ');
  const l = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) l[i]![j] = a[i] === b[j] ? 1 + l[i + 1]![j + 1]! : Math.max(l[i + 1]![j]!, l[i]![j + 1]!);
  const out: Piece[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ word: a[i++]!, change: 'keep' });
      j++;
    } else if (i < a.length && (j === b.length || l[i + 1]![j]! >= l[i]![j + 1]!)) out.push({ word: a[i++]!, change: 'drop' });
    else out.push({ word: b[j++]!, change: 'add' });
  }
  return out;
}

/** A log value at a given training time, linear between points. */
export function logAt(log: LogPoint[], spent: number, value: (p: LogPoint) => number): number {
  const j = log.findIndex((p) => p.spent >= spent);
  if (j === 0 || !log.length) return log[0] ? value(log[0]) : 0;
  if (j < 0) return value(log[log.length - 1]!);
  const a = log[j - 1]!;
  const b = log[j]!;
  const t = (spent - a.spent) / Math.max(1e-9, b.spent - a.spent);
  return value(a) + t * (value(b) - value(a));
}

/** Strand thickness 0..1 at every age, each strand scaled to its own largest value. */
export function strands(run: Run): { collect: number[]; search: number[]; shorten: number[] } {
  const at = (f: (p: LogPoint) => number) => {
    const v = run.ages.map((a) => logAt(run.log, a.spent, f));
    const top = Math.max(...v, 1e-9);
    return v.map((x) => x / top);
  };
  return { collect: at((p) => p.fresh + p.detours), search: at((p) => p.rate), shorten: at((p) => p.shorter) };
}

/** Numbers of the first version, from docs/experiments.md (arm `selfplay`, solved with 32 attempts). */
export const FIRST_VERSION = { solved: [6, 7], goal: 14, attempts: 32, stuckAt: 3, longer: 56 };
