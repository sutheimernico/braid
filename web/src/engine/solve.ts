import { run, same, type Value } from './lang';
import type { Sample } from './model';
import { encodeTask } from './tokens';

export type Example = [x: number[], y: Value];
export type Verdict = { outs: (Value | null)[]; ok: boolean[]; fits: boolean };
export type Attempt = Sample & Verdict;
type Sampler = { sample(prompt: number[], k: number, rand: (() => number) | null): Iterable<Sample> };

export function judge(prog: number[], examples: Example[]): Verdict {
  const outs = examples.map(([x]) => run(prog, x));
  const ok = outs.map((o, i) => same(o, examples[i]![1]));
  return { outs, ok, fits: ok.every(Boolean) };
}

/** Up to k attempts, ending with the first one that fits all shown examples. */
export function* attempts(m: Sampler, examples: Example[], k: number, rand: () => number): Generator<Attempt> {
  for (const s of m.sample(encodeTask(examples), k, rand)) {
    const v = judge(s.prog, examples);
    yield { ...s, ...v };
    if (v.fits) return;
  }
}
