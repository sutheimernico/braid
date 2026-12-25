/** A tiny made-up run for tests only. Nothing here reaches public/data. */
import type { Example } from '../engine/judge';
import type { Manifest } from '../engine/policy';
import type { Age, LogPoint, Run, TaskResult } from './types';

export function testRun(): Run {
  const inputs = Array.from({ length: 20 }, (_, i) => [i % 7, 3, 1]);
  const total = (x: number[]) => x.reduce((a, b) => a + b, 0);
  const no: TaskResult = [0, 0, 50, null];
  const age = (i: number, solved: number, tasks: TaskResult[]): Age => ({
    file: `models/age0${i}.bin`, bytes: 1, spent: i * 60, known: i * 100, solved, tasks,
  });
  const log = (spent: number, rate: number, shorter: number): LogPoint => ({
    spent, round: spent, known: spent * 10, shortened: spent, mean_len: 3, fresh: 10, invented: 0, shorter, rate, loss: 1,
  });
  const ages = [
    age(0, 0, [no, no]),
    age(1, 0.25, [[1, 1, 1, 'sum'], no]),
    age(2, 0.5, [[1, 1, 1, 'sum'], [1, 1, 3, 'sort rev']]),
  ];
  return {
    note: 'TEST', params: 1234, minutes: 2, opened: 50, words: 41, manifest: {} as Manifest, ages,
    log: [log(0, 0, 1), log(120, 0.4, 0.1)],
    arms: { braid: [{ seed: 0, curve: ages.map((a) => [a.spent, a.solved]), budgets: {} }] },
    shortcuts: [
      { spent: 30, before: 'rev rev sum', after: 'sum' },
      { spent: 10, before: 'sort head', after: 'min' },
    ],
    tasks: [
      { name: 'sum of the list', examples: inputs.map((x) => [x, total(x)] as Example) },
      { name: 'sort descending', examples: inputs.map((x) => [x, [...x].sort((a, b) => b - a)] as Example) },
    ],
    blind: { '50': { solved: 0.1, tasks: [1, 0] }, '500': { solved: 0.4, tasks: [1, 1] }, '5000': { solved: 0.7, tasks: [1, 1] } },
  };
}
