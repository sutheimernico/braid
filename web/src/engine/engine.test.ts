import { describe, expect, it } from 'vitest';
import raw from './fixtures.json';
import { pool, question } from './ask';
import { features } from './features';
import { judge, type Example } from './judge';
import { WORDS, parse, run, trace, type Value } from './lang';
import { Policy, softmax, type Manifest } from './policy';
import { foundBy, search } from './search';

type Fixtures = {
  words: string[]; vm: [string, number[], Value | null][];
  tasks: { examples: Example[]; source: number[]; prog: number[] | null; opened: number }[];
  model: { manifest: Manifest; hex: string };
  rows: { kind: number[][]; vals: number[][][]; word: number[]; left: number[] }[];
};
const fixtures = raw as unknown as Fixtures;
const hex = (s: string) => Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16)).buffer;
const policy = () => new Policy(fixtures.model.manifest, hex(fixtures.model.hex));

describe('interpreter', () => {
  it('knows the same words in the same order as Python', () => {
    expect([...WORDS]).toEqual(fixtures.words);
  });
  it('agrees with Python on every reference program', () => {
    expect(fixtures.vm.length).toBeGreaterThan(500);
    const wrong = fixtures.vm.filter(([p, xs, y]) => JSON.stringify(run(parse(p), xs)) !== JSON.stringify(y));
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
    expect(trace(parse('dup sum swap'), [3, 1, 2])).toEqual([
      { word: 'dup', stack: [[3, 1, 2], [3, 1, 2]] }, { word: 'sum', stack: [[3, 1, 2], 6] }, { word: 'swap', stack: [6, [3, 1, 2]] },
    ]);
    const bad = trace(parse('sum rev len'), [1, 2]);
    expect(bad).toHaveLength(2);
    expect(bad[1]!.stack).toBeNull();
  });
});

describe('judge', () => {
  it('does not take a number for a list with one element', () => {
    expect(judge(parse('sum'), [[[1, 2], [3]]]).fits).toBe(false);
    expect(judge(parse('sum'), [[[1, 2], 3]]).fits).toBe(true);
  });
});

describe('features', () => {
  it('match state.c on every state along the reference programs', () => {
    // The rows are the states before each word of each task's source program, in order.
    const got = fixtures.tasks.flatMap(({ examples, source }) =>
      source.map((_, t) =>
        features(examples.map(([x]) => (t ? trace(source, x)[t - 1]!.stack! : [x])), examples.map(([, y]) => y))));
    fixtures.rows.forEach((r, i) => {
      expect([...got[i]!.kind]).toEqual(r.kind.flat());
      expect([...got[i]!.vals]).toEqual(r.vals.flat(2));
    });
  });
  it('show the top four entries first and cut large numbers', () => {
    const f = features(Array.from({ length: 4 }, () => [[1], 2, 3, 4, 500]), [0, 0, 0, 0]);
    expect([...f.kind.slice(0, 5)]).toEqual([1, 1, 1, 1, 1]);
    expect(f.vals[0]).toBe(200);
  });
});

describe('policy', () => {
  it('matches PyTorch logits to 1e-2', () => {
    const p = policy();
    for (const r of fixtures.rows) {
      const got = p.read({ kind: Uint8Array.from(r.kind.flat()), vals: Uint8Array.from(r.vals.flat(2)) });
      expect(got.word).toHaveLength(r.word.length);
      r.word.forEach((v, i) => expect(Math.abs(got.word[i]! - v)).toBeLessThan(1e-2));
      r.left.forEach((v, i) => expect(Math.abs(got.left[i]! - v)).toBeLessThan(1e-2));
    }
  });
  it('rejects a weight file that does not fit its manifest', () => {
    expect(() => new Policy(fixtures.model.manifest, new ArrayBuffer(16))).toThrow();
    const m = structuredClone(fixtures.model.manifest);
    m.config.ff += 1;
    expect(() => new Policy(m, hex(fixtures.model.hex))).toThrow(/manifest/);
  });
  it('turns logits into a distribution', () => {
    expect(softmax([1000, 1000])).toEqual([0.5, 0.5]);
  });
});

describe('search', () => {
  it('finds the same programs after exactly as many opened states as Python', () => {
    const p = policy();
    expect(fixtures.tasks).toHaveLength(20);
    const got = fixtures.tasks.map((t) => {
      const o = [...search(p, t.examples, 40)];
      return { prog: foundBy(o), opened: o.length };
    });
    expect(got).toEqual(fixtures.tasks.map(({ prog, opened }) => ({ prog, opened })));
  });

  const second: Example[] = [[[3, 1, 2], 1], [[5, 4], 4], [[7, 9, 1], 9], [[2, 8, 8, 1], 8]];
  it('searches blind in order of length, never opening a state twice', () => {
    const o = [...search(null, second, 500)];
    expect(foundBy(o)!.map((w) => WORDS[w])).toEqual(['1', 'at']);
    o.forEach((x, i) => i && expect(x.prog.length).toBeGreaterThanOrEqual(o[i - 1]!.prog.length));
    const keys = o.slice(1).map((x) => JSON.stringify(x.stacks));
    expect(new Set(keys).size).toBe(keys.length);
    expect(o.every((x) => x.probs === null)).toBe(true);
  });
  it('stops at the limit and streams what it saw', () => {
    const o = [...search(policy(), [[[1, 2], 77], [[3, 4], -55], [[1, 1], 31], [[9, 2], 12]], 12)];
    expect(o).toHaveLength(12);
    expect(foundBy(o)).toBeNull();
    expect(o[0]!.stacks).toEqual([[[1, 2]], [[3, 4]], [[1, 1]], [[9, 2]]]);
    expect(o[0]!.probs!.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(o[0]!.fresh.length).toBeGreaterThan(5);
  });
});

describe('asking back', () => {
  const fit = (text: string, cost: number) => ({ prog: parse(text), cost });
  it('collects every fitting program when it searches on, and the first stays the first', () => {
    const examples: Example[] = [[[3, 1, 2], [1, 2, 3]], [[5, 4], [4, 5]], [[7, 9, 1], [1, 7, 9]], [[2, 8, 1], [1, 2, 8]]];
    const once = [...search(null, examples, 60)];
    const on = [...search(null, examples, 60, true)];
    expect(on).toHaveLength(60);
    const all = on.flatMap((o) => o.hits!.map(([w]) => [...o.prog, w]));
    expect(all[0]).toEqual(foundBy(once));
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(judge(p, examples).fits).toBe(true);
  });
  it('asks where the programs disagree and never where they agree', () => {
    const q = question([fit('rev', 1), fit('sort', 2), fit('sort sort', 9)], [[2, 2], [1, 2, 3], [2, 1]])!;
    expect(q.input).toEqual([1, 2, 3]); // the first of the two that split them
    expect(q.opinions.map((o) => o.value)).toEqual([[3, 2, 1], [1, 2, 3]]);
    expect(q.opinions[1]!.fits.map((f) => f.cost)).toEqual([2, 9]);
    expect(question([fit('sort', 1), fit('sort sort', 2)], pool(1))).toBeNull();
    expect(question([fit('sort', 1)], pool(1))).toBeNull();
  });
  it('draws the same valid questions for the same seed', () => {
    expect(pool(7)).toEqual(pool(7));
    expect(pool(7)).not.toEqual(pool(8));
    for (const x of pool(7)) expect(x.length >= 2 && x.length <= 6 && x.every((v) => v >= -9 && v <= 9)).toBe(true);
  });
});
