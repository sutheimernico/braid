/** Token layout, mirrors src/braid/tokens.py. */
import { MAX_OUT, WORDS } from './lang';
import type { Example } from './solve';

export const [SOLVE, INVENT, LB, RB, ARROW, SEP, PROG] = [1, 2, 3, 4, 5, 6, 7] as const;
const VAL0 = 8 + MAX_OUT;
export const WORD0 = 8 + 2 * MAX_OUT + 1;
export const END = WORDS.length;
export const N_OUT = WORDS.length + 1;

const list = (v: number[]) => [LB, ...v.map((x) => VAL0 + x), RB];

export const encodeTask = (examples: Example[]): number[] => [
  SOLVE,
  ...examples.flatMap(([x, y]) => [...list(x), ARROW, ...(typeof y === 'number' ? [VAL0 + y] : list(y)), SEP]),
  PROG,
];
