// @vitest-environment node
// @ts-expect-error the page itself has no Node types; only this test reads files
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { favourite, question, type Fit } from '../engine/ask';
import { judge } from '../engine/judge';
import { run as execute, same } from '../engine/lang';
import { Policy } from '../engine/policy';
import { search } from '../engine/search';
import { INPUTS } from '../ui/Ask';
import type { Run } from './types';

const file = (name: string) => readFileSync(new URL(`../../public/data/${name}`, import.meta.url));
const run = JSON.parse(file('run.json').toString()) as Run;

describe('the tasks shown as examples of a helpful question', () => {
  const last = file(run.ages[run.ages.length - 1]!.file);
  const policy = new Policy(run.manifest, last.buffer.slice(last.byteOffset, last.byteOffset + last.byteLength) as ArrayBuffer);
  it.each(run.ask!.helps)('task %i is wrong at first and right after honest answers', (i) => {
    const { examples } = run.tasks[i]!;
    let left: Fit[] = [...search(policy, examples.slice(0, 4), run.ask!.opened, true)]
      .flatMap((o) => o.hits!.map(([w, cost]) => ({ prog: [...o.prog, w], cost })));
    const right = (f: Fit | null) => !!f && judge(f.prog, examples.slice(4)).fits;
    expect(right(favourite(left))).toBe(false);
    const truth = left.find(right)!;
    for (let q = question(left, INPUTS); q; q = question(left, INPUTS)) left = q.opinions.find((o) => same(o.value, execute(truth.prog, q!.input)))!.fits;
    expect(right(favourite(left))).toBe(true);
  });
});
