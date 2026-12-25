/** A tiny made-up run for tests only. Nothing here reaches public/data. */
import type { Manifest } from '../engine/model';
import type { Example } from '../engine/solve';
import type { Age, LogPoint, Run } from './types';

export function testRun(): Run {
  const inputs = Array.from({ length: 20 }, (_, i) => [i % 7, 3, 1]);
  const total = (x: number[]) => x.reduce((a, b) => a + b, 0);
  const age = (i: number, tries: number[], solved: number): Age => ({
    file: `models/age0${i}.bin`, bytes: 1, it: i, compute: i * 50, seconds: i * 60, cap: 2 + i, pass1: 0, solved, tries,
    answers: ['sum', 'sort rev 2 take'].map((a, k) => (tries[k] ? a : null)),
    inventions: ['sum rev', '1 +', 'rev rev', 'sum'],
  });
  const log = (compute: number, rate: number, invalid: number): LogPoint => ({
    it: compute, compute, known: compute, known_len: 2, programs_run: 1, cap: 2, invalid, trivial: 0, new_invented: 10,
    new_hindsight: 0, rate, any: rate, loss: 1,
  });
  const ages = [age(0, [0, 0], 0), age(1, [1, 3], 0.25), age(2, [1, 1], 0.5)];
  const points = [log(0, 0, 1), log(100, 0.4, 0.1)];
  return {
    note: 'TEST', params: 1234, k: 32, seed: 0, manifest: {} as Manifest, ages, log: points,
    arms: { selfplay: [{ seed: 0, curve: ages, log: points, near: [], solved_clean: 0.5 }] },
    tasks: [
      { name: 'sum of the list', examples: inputs.map((x) => [x, total(x)] as Example) },
      { name: 'sort descending', examples: inputs.map((x) => [x, [...x].sort((a, b) => b - a)] as Example) },
    ],
    baselines: { budget: 1000, blind: { '32': 0.01 }, blind_short: { '32': 0.02 }, brute: [{ task: 'a', prog: [28], tried: 4, right: true }, { task: 'b', prog: null, tried: 9, right: false }] },
    dreams: null,
  };
}
