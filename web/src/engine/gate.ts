/** The data gate, replayed in the browser for the page's walkthrough (see src/braid/gate.py). */
import { run, same } from './lang';
import { rng } from './rng';
import { judge, type Example } from './solve';

export type Fate = 'crash' | 'constant' | 'same' | 'exam' | 'known' | 'task';

/** Lists of 2 to 6 numbers from the same mix of ranges the training uses. */
export function inputs(rand: () => number, n: number): number[][] {
  return Array.from({ length: n }, () => {
    const lo = rand() < 0.25 ? -9 : 0;
    const hi = rand() < 0.33 ? 3 : 9;
    const len = 2 + Math.floor(rand() * 5);
    return Array.from({ length: len }, () => lo + Math.floor(rand() * (hi - lo + 1)));
  });
}

const PROBES = inputs(rng(20261225), 48);

/** What happens to each invention, in order. `exams` are the held-back benchmark examples. */
export function sift(progs: number[][], exams: Example[][]): Fate[] {
  const seen = new Set<string>();
  return progs.map((prog) => {
    const outs = PROBES.map((x) => run(prog, x));
    if (outs.includes(null)) return 'crash';
    if (outs.every((o) => same(o, outs[0]!))) return 'constant';
    if (outs.every((o, i) => same(o, PROBES[i]!))) return 'same';
    if (exams.some((ex) => judge(prog, ex).fits)) return 'exam';
    const key = JSON.stringify(outs);
    if (seen.has(key)) return 'known';
    seen.add(key);
    return 'task';
  });
}

/** Fresh examples for a program, as the solver would see them; null when it fails too often. */
export function examplesFor(prog: number[], seed: number, n = 4): Example[] | null {
  const out: Example[] = [];
  for (const x of inputs(rng(seed), 60)) {
    const y = run(prog, x);
    if (y !== null && out.push([x, y]) === n) return out;
  }
  return null;
}
