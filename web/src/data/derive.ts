/** Everything the page claims about results is computed here from run.json, never written by hand. */
import type { ArmRun, Dreams, LogPoint, Run } from './types';

export type Metric = 'solved' | 'pass1';
export type Range = { min: number; max: number; mean: number; n: number };
/** ahead/behind: the seeds do not overlap. open: they do, or there is only one seed. */
export type Verdict = 'ahead' | 'behind' | 'open';

export const SHOWN = 4;

export function range(values: number[]): Range {
  return {
    min: Math.min(...values), max: Math.max(...values), n: values.length,
    mean: values.reduce((a, b) => a + b, 0) / values.length,
  };
}

export const finals = (runs: ArmRun[], metric: Metric = 'solved'): Range =>
  range(runs.map((r) => r.curve[r.curve.length - 1]![metric]));

export function compare(a: Range, b: Range): Verdict {
  if (a.n < 2 || b.n < 2) return 'open';
  if (a.min > b.max) return 'ahead';
  if (b.min > a.max) return 'behind';
  return 'open';
}

export type DreamScore = { learn: Range; frozen: Range; verdict: Verdict; failed: number };
export function dreamScore(d: Dreams): DreamScore {
  const seeds = [...new Set(d.rows.map((r) => r.seed))];
  const count = (learn: boolean) =>
    range(seeds.map((s) => d.rows.filter((r) => r.seed === s && r.learn === learn && r.right).length));
  const learn = count(true);
  const frozen = count(false);
  return { learn, frozen, verdict: compare(learn, frozen), failed: d.failed };
}

export type Finding =
  | { id: 'H1'; own: Range; blind: number; many: { k: number; v: number }; verdict: Verdict }
  | { id: 'H2' | 'H3' | 'H4'; own: Range; other: Range; verdict: Verdict }
  | { id: 'H5'; score: DreamScore };

/** The pre-registered hypotheses from docs/experiments.md that the exported data can answer. */
export function findings(run: Run): Finding[] {
  const self = run.arms.selfplay;
  const out: Finding[] = [];
  if (self) {
    const own = finals(self);
    const blind = run.baselines.blind[String(run.k)] ?? 0;
    // "Well above" was not given a number beforehand. The strict reading used here: every seed also
    // beats blind sampling with the largest number of attempts measured.
    const many = Object.entries(run.baselines.blind).map(([k, v]) => ({ k: Number(k), v })).reduce((a, b) => (b.k > a.k ? b : a));
    out.push({ id: 'H1', own, blind, many, verdict: own.n < 2 ? 'open' : own.min > many.v ? 'ahead' : own.max <= blind ? 'behind' : 'open' });
    for (const [id, arm] of [['H2', 'random'], ['H3', 'flood'], ['H4', 'nogate']] as const) {
      const runs = run.arms[arm];
      if (!runs) continue;
      const other = finals(runs);
      out.push({ id, own, other, verdict: compare(own, other) });
    }
  }
  if (run.dreams) out.push({ id: 'H5', score: dreamScore(run.dreams) });
  return out;
}

export const bruteSolved = (run: Run): number =>
  run.baselines.brute.filter((b) => b.right).length / run.baselines.brute.length;

/** Tasks no checkpoint ever solved, and how many of those plain search finds. */
export function neverSolved(run: Run): { tasks: number[]; brute: number } {
  const tasks = run.tasks.map((_, i) => i).filter((i) => run.ages.every((a) => !a.tries[i]));
  return { tasks, brute: tasks.filter((i) => run.baselines.brute[i]?.right).length };
}

/**
 * The opening task: solved at the end and not at birth, with an answer of three words or more,
 * learned as close to mid-life as possible, so that the slider has something to show.
 */
export function openingTask(run: Run): number {
  const last = run.ages[run.ages.length - 1]!;
  const mid = run.ages.length / 2;
  let best = 0;
  let score = -Infinity;
  run.tasks.forEach((_, i) => {
    if (!last.tries[i]) return;
    const first = run.ages.findIndex((a) => a.tries[i]);
    const words = last.answers[i]?.split(' ').length ?? 0;
    const s = (words >= 3 ? 10 : words * 2) - Math.abs(first - mid) - last.tries[i]! / 8 - (first === 0 ? 50 : 0);
    if (s > score) [best, score] = [i, s];
  });
  return best;
}

/** A log value at a given amount of compute, linear between points. Gaps count as 0. */
export function logAt(log: LogPoint[], compute: number, value: (p: LogPoint) => number): number {
  const j = log.findIndex((p) => p.compute >= compute);
  if (j === 0 || !log.length) return log[0] ? value(log[0]) : 0;
  if (j < 0) return value(log[log.length - 1]!);
  const a = log[j - 1]!;
  const b = log[j]!;
  const t = (compute - a.compute) / Math.max(1, b.compute - a.compute);
  return value(a) + t * (value(b) - value(a));
}

/** Strand thickness 0..1 at every age, each strand scaled to its own largest value. */
export function strands(run: Run): { invent: number[]; solve: number[]; check: number[] } {
  const at = (f: (p: LogPoint) => number) => {
    const v = run.ages.map((a) => logAt(run.log, a.compute, f));
    const top = Math.max(...v, 1e-9);
    return v.map((x) => x / top);
  };
  return {
    invent: at((p) => p.new_invented ?? 0),
    solve: at((p) => p.rate ?? 0),
    check: at((p) => (p.invalid ?? 0) + (p.trivial ?? 0)),
  };
}
