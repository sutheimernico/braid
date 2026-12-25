/** What the network sees of a state. Mirrors `feature` in src/braid/state.c. */
import type { Value } from './lang';

export const SHOWN = 4; // examples per task
export const SLOTS = 4; // stack entries the network sees per example, top first
export const TOK = SLOTS + 1; // plus the wanted result
export const VALS = 8; // numbers it sees per entry
const BIG = 200;
const SMALL = 201;

export type Features = { kind: Uint8Array; vals: Uint8Array };

/** kind: 0 empty, 1 number, 2 + length for a list. vals: 0 pad, 1..199 for -99..99, then beyond. */
export function features(stacks: Value[][], goals: Value[]): Features {
  const kind = new Uint8Array(SHOWN * TOK);
  const vals = new Uint8Array(SHOWN * TOK * VALS);
  const put = (v: Value, slot: number) => {
    const list = typeof v === 'number' ? [v] : v;
    kind[slot] = typeof v === 'number' ? 1 : 2 + v.length;
    for (let i = 0; i < VALS && i < list.length; i++) {
      const x = list[i]!;
      vals[slot * VALS + i] = x > 99 ? BIG : x < -99 ? SMALL : x + 100;
    }
  };
  for (let e = 0; e < SHOWN; e++) {
    const s = stacks[e]!;
    for (let j = 0; j < SLOTS && j < s.length; j++) put(s[s.length - 1 - j]!, e * TOK + j);
    put(goals[e]!, e * TOK + SLOTS);
  }
  return { kind, vals };
}
