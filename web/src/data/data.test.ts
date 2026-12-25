import { describe, expect, it } from 'vitest';
import { compare, dreamScore, finals, findings, logAt, openingTask, range, strands, worked } from './derive';
import { parseInput, parseOutput } from './examples';
import { testRun } from './testRun';

describe('derived claims', () => {
  it('calls a difference only when the seeds do not overlap', () => {
    expect(compare(range([0.6, 0.7]), range([0.4, 0.5]))).toBe('ahead');
    expect(compare(range([0.4, 0.5]), range([0.6, 0.7]))).toBe('behind');
    expect(compare(range([0.4, 0.6]), range([0.5, 0.7]))).toBe('open');
    expect(compare(range([0.6, 0.7]), range([0.6, 0.5]))).toBe('open');
  });
  it('never decides from a single seed', () => {
    expect(compare(range([0.9]), range([0.1, 0.2]))).toBe('open');
  });
  it('uses the last evaluation of every seed', () => {
    expect(finals(testRun().arms.selfplay!)).toMatchObject({ min: 0.5, max: 0.5, n: 1 });
  });
  it('lists only hypotheses the data can answer', () => {
    const run = testRun();
    expect(findings(run).map((f) => f.id)).toEqual(['H1']);
    run.arms.flood = run.arms.selfplay!;
    expect(findings(run).map((f) => f.id)).toEqual(['H1', 'H3']);
  });
  it('confirms H1 only with several seeds that all beat the strongest blind guessing', () => {
    const run = testRun();
    const verdict = () => (findings(run)[0] as { verdict: string }).verdict;
    expect(verdict()).toBe('open'); // one seed
    run.arms.selfplay!.push(run.arms.selfplay![0]!);
    expect(verdict()).toBe('ahead');
    expect(worked(run)).toBe(true);
    run.baselines.blind['2048'] = 0.6;
    expect(verdict()).toBe('missed');
    expect(worked(run)).toBe(false);
  });
  it('counts test-time learning per seed and only when the hidden examples hold', () => {
    const row = (seed: number, learn: boolean, right: boolean) => ({ task: 'x', seed, learn, right, samples: 1, prog: 'sum', rounds: [] });
    const s = dreamScore({ ckpt: '', failed: 3, rows: [row(0, true, true), row(0, true, false), row(1, true, true), row(0, false, false), row(1, false, false)] });
    expect([s.learn.min, s.learn.max, s.frozen.max, s.verdict]).toEqual([1, 1, 0, 'ahead']);
  });
  it('opens on a task that is learned along the way', () => {
    expect(openingTask(testRun())).toBe(1);
  });
  it('reads the log between two points and scales every strand to its own maximum', () => {
    const run = testRun();
    expect(logAt(run.log, 50, (p) => p.known)).toBe(50);
    expect(strands(run).solve).toEqual([0, 0.5, 1]);
    expect(strands(run).check[0]).toBe(1);
  });
});

describe('own examples', () => {
  it('reads the usual ways of writing a list', () => {
    for (const t of ['3 1 2', '3, 1, 2', '[3 1 2]', ' 3;1;2 ']) expect(parseInput(t)).toEqual({ value: [3, 1, 2] });
    expect(parseInput('−3 1')).toEqual({ value: [-3, 1] });
  });
  it('keeps numbers and one-element lists apart', () => {
    expect(parseOutput('7')).toEqual({ value: 7 });
    expect(parseOutput('[7]')).toEqual({ value: [7] });
    expect(parseOutput('[]')).toEqual({ value: [] });
  });
  it('says what is wrong', () => {
    expect(parseInput('')).toEqual({ problem: 'empty' });
    expect(parseInput('1')).toEqual({ problem: 'length' });
    expect(parseInput('1 2 3 4 5 6 7')).toEqual({ problem: 'length' });
    expect(parseInput('1 a')).toEqual({ problem: 'chars' });
    expect(parseOutput('100')).toEqual({ problem: 'range' });
    expect(parseOutput('1 2 3 4 5 6 7 8 9')).toEqual({ problem: 'outLength' });
  });
});
