import { describe, expect, it } from 'vitest';
import fixtures from './fixtures.json';
import { WORDS, parse, run, show, trace, type Value } from './lang';
import { END, N_OUT, encodeTask, INVENT } from './tokens';
import { Model, type Manifest } from './model';
import { rng } from './rng';
import { attempts, judge, type Example } from './solve';
import { sift } from './gate';

const hex = (s: string) => Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16)).buffer;
const model = () => new Model(fixtures.model.manifest as Manifest, hex(fixtures.model.hex));

describe('interpreter', () => {
  it('knows the same words in the same order as Python', () => {
    expect([...WORDS]).toEqual(fixtures.words);
  });

  it('agrees with Python on every reference program', () => {
    const cases = fixtures.vm as [string, number[], Value | null][];
    expect(cases.length).toBeGreaterThan(500);
    const wrong = cases.filter(([p, xs, y]) => JSON.stringify(run(parse(p), xs)) !== JSON.stringify(y));
    expect(wrong).toEqual([]);
  });

  it('divides like Python: floor, and the remainder takes the sign of the divisor', () => {
    expect(run(parse('2 /'), [-3, 3])).toEqual([-2, 1]);
    expect(run(parse('0 3 - %'), [4, -4])).toEqual([-2, -1]);
  });

  it('never returns negative zero', () => {
    expect(Object.is((run(parse('0 *'), [-3, 3]) as number[])[0], 0)).toBe(true);
  });

  it('rejects unfinished stacks, large values and long lists', () => {
    expect(run(parse('dup'), [1, 2])).toBeNull();
    expect(run(parse('10 * sum'), [9, 9])).toBeNull();
    expect(run(parse('dup join'), [1, 2, 3, 4, 5])).toBeNull();
    expect(run(parse('dup dup dup dup dup dup'), [1, 2])).toBeNull();
  });

  it('traces the stack after every word and stops at the failing one', () => {
    expect(trace(parse('dup sum swap len /'), [3, 1, 2])).toEqual([
      { word: 'dup', stack: [[3, 1, 2], [3, 1, 2]] },
      { word: 'sum', stack: [[3, 1, 2], 6] },
      { word: 'swap', stack: [6, [3, 1, 2]] },
      { word: 'len', stack: [6, 3] },
      { word: '/', stack: [2] },
    ]);
    const bad = trace(parse('sum rev len'), [1, 2]);
    expect(bad).toHaveLength(2);
    expect(bad[1]!.stack).toBeNull();
  });
});

describe('model', () => {
  const task = fixtures.task.x.map((x, i) => [x, fixtures.task.y[i]!] as Example);

  it('builds the same prompt', () => {
    expect(encodeTask(task)).toEqual(fixtures.cases[0]!.prompt);
    expect([INVENT]).toEqual(fixtures.cases[1]!.prompt);
  });

  it('matches PyTorch logits to 1e-2', () => {
    const m = model();
    for (const c of fixtures.cases) {
      const got = m.prefill(c.prompt);
      expect(got).toHaveLength(N_OUT);
      c.logits.forEach((v, i) => expect(Math.abs(got[i]! - v)).toBeLessThan(1e-2));
    }
  });

  it('writes the same greedy programs', () => {
    const m = model();
    for (const c of fixtures.cases) {
      const [a] = [...m.sample(c.prompt, 1, null)];
      expect(a!.prog).toEqual(c.greedy);
    }
  });

  it('decodes with the cache exactly as if the words had been part of the prompt', () => {
    const m = model();
    const [a] = [...m.sample(fixtures.cases[0]!.prompt, 1, rng(3))];
    const again = [...m.sample(fixtures.cases[0]!.prompt, 3, rng(3))];
    expect(again[0]!.prog).toEqual(a!.prog); // earlier attempts must not leak into later ones
    expect([...m.sample(fixtures.cases[0]!.prompt, 3, rng(3))]).toEqual(again);
  });

  it('returns a distribution per written word and never starts with END', () => {
    for (const a of model().sample([INVENT], 20, rng(1))) {
      expect(a.prog.length).toBeGreaterThan(0);
      expect(a.prog.length).toBeLessThanOrEqual(10);
      expect(a.probs.length).toBe(a.prog.length + (a.prog.length < 10 ? 1 : 0));
      expect(a.probs[0]![END]).toBe(0);
      for (const p of a.probs) expect(p.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 4);
    }
  });

  it('rejects a weight file that is shorter than its manifest says', () => {
    expect(() => new Model(fixtures.model.manifest as Manifest, new ArrayBuffer(16))).toThrow();
  });
});

describe('solving', () => {
  const sorted: Example[] = [[[3, 1, 2], [1, 2, 3]], [[5, 4], [4, 5]]];

  it('judges against the shown examples', () => {
    expect(judge(parse('sort'), sorted)).toEqual({ outs: [[1, 2, 3], [4, 5]], ok: [true, true], fits: true });
    expect(judge(parse('rev'), sorted).ok).toEqual([false, true]);
    expect(judge(parse('sum rev'), sorted).outs).toEqual([null, null]);
  });

  it('does not take a number for a list with one element', () => {
    expect(judge(parse('sum'), [[[1, 2], [3]]]).fits).toBe(false);
  });

  it('stops at the first attempt that fits', () => {
    const fake = {
      *sample() {
        for (const p of ['rev', 'sort', 'uniq']) yield { prog: parse(p), probs: [] };
      },
    };
    expect([...attempts(fake, sorted, 32, rng(1))].map((a) => show(a.prog))).toEqual(['rev', 'sort']);
  });
});

describe('gate', () => {
  it('sorts inventions by what they do', () => {
    const tasks: Example[][] = [[[[3, 1], 4], [[2, 2], 4], [[5, 1, 1], 7]]];
    const progs = ['sum rev', 'drop 1', 'rev rev', 'sum', 'sum 1 +', '1 swap sum +'].map(parse);
    expect(sift(progs, tasks)).toEqual(['crash', 'constant', 'same', 'exam', 'task', 'known']);
  });
});
