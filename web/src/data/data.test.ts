import { describe, expect, it } from 'vitest';
import { parse, run as execute, show } from '../engine/lang';
import { search } from '../engine/search';
import {
  align, bestShortcuts, compare, detours, finals, findings, goals, levels, logAt, openingTask, outcome, raceResult, range, searchHelped, strands, worked,
} from './derive';
import { parseInput, parseOutput } from './examples';
import { testRun } from './testRun';
import type { Run } from './types';

const withRuns = (...solved: number[]): Run => {
  const run = testRun();
  run.arms.braid = solved.map((s, seed) => ({ seed, curve: [[0, 0], [9, s]], budgets: {} }));
  return run;
};
const verdict = (run: Run, id: string) => findings(run).find((f) => f.id === id)!.verdict;

describe('derived claims', () => {
  it('calls a difference only when the runs do not overlap, and never from one run', () => {
    expect(compare(range([0.6, 0.7]), range([0.4, 0.5]))).toBe('ahead');
    expect(compare(range([0.4, 0.5]), range([0.6, 0.7]))).toBe('behind');
    expect(compare(range([0.4, 0.6]), range([0.5, 0.7]))).toBe('open');
    expect(compare(range([0.9]), range([0.1, 0.2]))).toBe('open');
  });
  it('uses the last evaluation of every run', () => {
    expect(finals(testRun().arms.braid!)).toMatchObject({ min: 0.5, max: 0.5, n: 1 });
  });
  it('says yes against equal work only when several runs are all ahead', () => {
    expect(verdict(withRuns(0.5), 'blind')).toBe('open');
    expect(verdict(withRuns(0.5, 0.6), 'blind')).toBe('ahead');
    expect(verdict(withRuns(0.05, 0.6), 'blind')).toBe('open');
    expect(verdict(withRuns(0.05, 0.1), 'blind')).toBe('behind');
  });
  it('misses a goal as soon as one run does not clear it', () => {
    const goals = (...v: number[]) => findings(withRuns(...v)).flatMap((f) => (f.id === 'goal' ? [[f.factor, f.verdict]] : []));
    expect(goals(0.39, 0.5)).toEqual([[10, 'behind'], [100, 'behind']]);
    expect(goals(0.4, 0.5)).toEqual([[10, 'behind'], [100, 'behind']]);
    expect(goals(0.5, 0.6)).toEqual([[10, 'ahead'], [100, 'behind']]);
    expect(goals(0.9)).toEqual([[10, 'open'], [100, 'open']]);
  });
  it('says "learns" when every run beats blind search, and keeps the benefit of the own search apart', () => {
    const run = withRuns(0.5, 0.6);
    expect([worked(run), searchHelped(run)]).toEqual([true, null]);
    run.arms.nosearch = withRuns(0.5, 0.55).arms.braid!;
    expect([worked(run), searchHelped(run)]).toEqual([true, 'open']);
    expect(worked(withRuns(0.05, 0.6))).toBe(false);
    delete run.arms.braid;
    expect(findings(run)).toEqual([]);
  });
  it('counts the goals set beforehand, narrow only when some run clears one', () => {
    const run = withRuns(0.38, 0.42); // blind search: 0.4 with ten times, 0.7 with a hundred times the work
    run.arms.nosearch = withRuns(0.39, 0.42).arms.braid!;
    expect(goals(run)).toEqual({ total: 3, met: 0, missed: 3, narrow: 1 });
    run.arms.braid = withRuns(0.5, 0.6).arms.braid!;
    expect(goals(run)).toEqual({ total: 3, met: 2, missed: 1, narrow: 0 });
    expect(goals(withRuns(0.9))).toEqual({ total: 2, met: 0, missed: 0, narrow: 0 });
  });
  it('compares model and blind search budget by budget, also when blind search overtakes', () => {
    const run = withRuns(0.5, 0.5);
    const b = (a: number, c: number, d: number) => ({ '10': { solved: 0.1 }, '50': { solved: a }, '500': { solved: c }, '5000': { solved: d } });
    run.arms.braid![0]!.budgets = b(0.5, 0.35, 0.6);
    run.arms.braid![1]!.budgets = b(0.6, 0.45, 0.65);
    expect(levels(run, 4).map((l) => [l.opened, l.verdict])).toEqual([[50, 'ahead'], [500, 'open'], [5000, 'behind']]);
    expect(levels(run, 8)).toEqual([]);
  });
  it('opens on a task that is learned and that blind search finds only with more work', () => {
    expect(openingTask(testRun())).toBe(1);
  });
  it('reads the log between two points and scales every strand to its own maximum', () => {
    const run = testRun();
    expect(logAt(run.log, 60, (p) => p.known)).toBe(600);
    expect(strands(run).search).toEqual([0, 0.5, 1]);
    expect(strands(run).shorten[0]).toBe(1);
  });
  it('gets finite strands from the log exactly as scripts/export_climb.py writes it', () => {
    const run = testRun();
    // `thin` in the script: the last value of the first five, the mean of the others.
    run.log = JSON.parse(`[
      {"spent":63.0,"round":52,"known":6598,"shortened":854,"mean_len":4.771,"fresh":97.3585,"detours":53.1852,"shorter":10.037,"rate":0.3084,"loss":2.6599},
      {"spent":122.8,"round":105,"known":12379,"shortened":1354,"mean_len":4.877,"fresh":58.4151,"detours":103.1923,"shorter":7.5385,"rate":0.3361,"loss":2.1325}]`) as Run['log'];
    const all = Object.values(strands(run)).flat();
    expect(all).toHaveLength(9);
    expect(all.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
    expect(strands(run).collect[0]).toBeCloseTo(150.5437 / 161.45, 1);
  });
});

describe('race', () => {
  const at = (o: 'right' | 'fits' | 'fluke' | 'none', opened: number) => ({ outcome: o, opened });
  it('names the winner by work, in both directions', () => {
    expect(raceResult(at('right', 4), at('right', 400))).toMatchObject({ id: 'less', factor: 100 });
    expect(raceResult(at('fits', 40), at('fits', 10))).toMatchObject({ id: 'more', factor: 4 });
    expect(raceResult(at('right', 7), at('right', 7)).id).toBe('equal');
  });
  it('does not count a lucky fit as arriving', () => {
    expect(raceResult(at('fluke', 2), at('right', 400)).id).toBe('onlyBlind');
    expect(raceResult(at('right', 2), at('none', 5000)).id).toBe('onlyModel');
    expect(raceResult(at('none', 50), at('fluke', 9)).id).toBe('neither');
  });
  it('checks a program on the hidden examples', () => {
    const hidden = testRun().tasks[0]!.examples;
    expect([outcome(parse('sum'), hidden), outcome(parse('max'), hidden), outcome(null, hidden), outcome(parse('max'), [])]).toEqual(['right', 'fluke', 'none', 'fits']);
  });
});

describe('what a search leaves behind', () => {
  it('collects detours that answer another question, each answer once', () => {
    const examples = testRun().tasks[1]!.examples.slice(0, 4);
    const found = detours([...search(null, examples, 30)], examples, 100);
    expect(found.length).toBeGreaterThan(5);
    expect(new Set(found.map((d) => JSON.stringify(d.outs))).size).toBe(found.length);
    for (const d of found) expect(d.outs).toEqual(examples.map(([x]) => execute(d.prog, x)));
  });
  it('lines up a program with its shortcut', () => {
    const t = (a: string, b: string) => align(a, b).map((p) => ({ keep: '', drop: '-', add: '+' })[p.change] + p.word).join(' ');
    expect(t('len 1 2 + +', 'len 3 +')).toMatch(/^len/);
    expect(t('last 1 drop', 'last')).toBe('last -1 -drop');
    const pieces = align('min 3 3 10 / - lo', 'min 3 lo');
    expect(pieces.filter((p) => p.change !== 'add').map((p) => p.word).join(' ')).toBe('min 3 3 10 / - lo');
    expect(pieces.filter((p) => p.change !== 'drop').map((p) => p.word).join(' ')).toBe('min 3 lo');
  });
  it('shows the largest saving first', () => {
    expect(bestShortcuts(testRun()).map((s) => s.after)).toEqual(['sum', 'min']);
    expect(show(parse('sort head'))).toBe('sort head');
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
