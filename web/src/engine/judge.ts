import { run, same, type Value } from './lang';

export type Example = [x: number[], y: Value];
export type Verdict = { outs: (Value | null)[]; ok: boolean[]; fits: boolean };

export function judge(prog: number[], examples: Example[]): Verdict {
  const outs = examples.map(([x]) => run(prog, x));
  const ok = outs.map((o, i) => same(o, examples[i]![1]));
  return { outs, ok, fits: ok.every(Boolean) };
}
