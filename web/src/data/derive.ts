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

/** How much work blind search needs to solve as much: more than `over` states, at most `upTo`. */
export type Bracket = { over: number | null; upTo: number | null };
export function blindEquivalent(run: Run, solved: number): Bracket {
  const levels = blindLevels(run);
  const i = levels.findIndex((l) => l.solved >= solved);
  if (i < 0) return { over: levels[levels.length - 1]?.opened ?? null, upTo: null };
  return { over: levels[i - 1]?.opened ?? null, upTo: levels[i]!.opened };
}

export type Finding =
  | { id: 'blind'; own: Range; blind: number; verdict: Verdict }
  | { id: 'work'; weakest: number; bracket: Bracket; verdict: Verdict }
  | { id: 'arm'; arm: string; own: Range; other: Range; verdict: Verdict };

export function findings(run: Run): Finding[] {
  const mine = run.arms[OWN];
  if (!mine?.length) return [];
  const own = finals(mine);
  const level = run.blind[String(run.opened)]?.solved;
  const out: Finding[] = [];
  if (level !== undefined) {
    const verdict = own.max <= level ? 'behind' : own.n > 1 && own.min > level ? 'ahead' : 'open';
    out.push({ id: 'blind', own, blind: level, verdict });
    const bracket = blindEquivalent(run, own.min);
    const saves = bracket.over !== null && bracket.over >= run.opened;
    out.push({ id: 'work', weakest: own.min, bracket, verdict: !saves ? 'behind' : own.n > 1 ? 'ahead' : 'open' });
  }
  for (const [arm, runs] of Object.entries(run.arms)) {
    if (arm === OWN || !runs.length) continue;
    const other = finals(runs);
    out.push({ id: 'arm', arm, own, other, verdict: compare(own, other) });
  }
  return out;
}

/** "Teaches itself" may only stand in the headline when every run beats blind search at equal work. */
export const worked = (run: Run): boolean => findings(run).some((f) => f.id === 'blind' && f.verdict === 'ahead');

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
export function strands(run: Run): { invent: number[]; search: number[]; shorten: number[] } {
  const at = (f: (p: LogPoint) => number) => {
    const v = run.ages.map((a) => logAt(run.log, a.spent, f));
    const top = Math.max(...v, 1e-9);
    return v.map((x) => x / top);
  };
  return { invent: at((p) => p.fresh + p.invented), search: at((p) => p.rate), shorten: at((p) => p.shorter) };
}

/** Numbers of the first version, from docs/experiments.md (arm `selfplay`, solved with 32 attempts). */
export const FIRST_VERSION = { solved: [6, 7], goal: 14, attempts: 32, stuckAt: 3, longer: 56 };
