/** The braid language. Mirrors src/braid/lang.py; fixtures.json holds the two together. */

export const WORDS = [
  '0', '1', '2', '3', '4', '5', '10',
  'dup', 'swap', 'over', 'drop',
  '+', '-', '*', '/', '%', 'lo', 'hi',
  '<', '>', '=',
  'keep', 'rev', 'sort', 'uniq', 'take', 'skip', 'join',
  'sum', 'prod', 'max', 'min', 'len', 'head', 'last',
  'scan+', 'scanhi', 'delta', 'iota', 'box', 'at',
] as const;
export type Word = (typeof WORDS)[number];

export const MAX_PROG = 10;
export const MAX_OUT = 99;
export const MAX_OUT_LEN = 8;
export const MIN_IN_LEN = 2;
export const MAX_IN_LEN = 6;
const MAX_STACK = 6;
const MAX_LIST = 16;
const MAX_MID = 9999;

export type Value = number | number[];
export type Step = { word: Word; stack: Value[] | null };

class Invalid extends Error {}
// One shared instance: a search hits this thousands of times and nobody reads the stack trace.
const INVALID = new Invalid();

const need: (cond: boolean) => asserts cond = (cond) => {
  if (!cond) throw INVALID;
};

const isList = (v: Value): v is number[] => typeof v !== 'number';

export const parse = (text: string): number[] =>
  text.split(/\s+/).filter(Boolean).map((w) => (WORDS as readonly string[]).indexOf(w));
export const show = (prog: number[]): string => prog.map((i) => WORDS[i]).join(' ');

const SCALAR: Partial<Record<Word, (a: number, b: number) => number>> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => {
    need(b !== 0);
    return Math.floor(a / b);
  },
  '%': (a, b) => {
    need(b !== 0);
    return a - b * Math.floor(a / b); // Python: the remainder takes the divisor's sign
  },
  lo: Math.min,
  hi: Math.max,
  '<': (a, b) => +(a < b),
  '>': (a, b) => +(a > b),
  '=': (a, b) => +(a === b),
};

function broadcast(f: (a: number, b: number) => number, a: Value, b: Value): Value {
  if (!isList(a)) return isList(b) ? b.map((y) => f(a, y)) : f(a, b);
  if (!isList(b)) return a.map((x) => f(x, b));
  need(a.length === b.length);
  return a.map((x, i) => f(x, b[i]!));
}

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

const LIST: Partial<Record<Word, (a: number[]) => Value>> = {
  rev: (a) => [...a].reverse(),
  sort: (a) => [...a].sort((x, y) => x - y),
  uniq: (a) => [...new Set(a)],
  sum,
  len: (a) => a.length,
  prod: (a) =>
    a.reduce((p, v) => {
      need(Math.abs(p * v) <= MAX_MID);
      return p * v;
    }, 1),
  'scan+': (a) => a.map((_, i) => sum(a.slice(0, i + 1))),
  scanhi: (a) => a.map((_, i) => Math.max(...a.slice(0, i + 1))),
  delta: (a) => a.slice(1).map((v, i) => v - a[i]!),
};
const NONEMPTY: Partial<Record<Word, (a: number[]) => number>> = {
  max: (a) => Math.max(...a),
  min: (a) => Math.min(...a),
  head: (a) => a[0]!,
  last: (a) => a[a.length - 1]!,
};

function check(v: Value): Value {
  if (!isList(v)) {
    need(Math.abs(v) <= MAX_MID);
    return v + 0; // -0 would print and compare differently from Python's 0
  }
  need(v.length <= MAX_LIST && v.every((x) => Math.abs(x) <= MAX_MID));
  return v.map((x) => x + 0);
}

function step(stack: Value[], word: Word): Value[] {
  const s = [...stack];
  const pop = (): Value => {
    need(s.length > 0);
    return s.pop()!;
  };
  const scalar = SCALAR[word];
  const list = LIST[word];
  const nonempty = NONEMPTY[word];
  if (/^\d/.test(word)) s.push(Number(word));
  else if (scalar) {
    const b = pop();
    const a = pop();
    s.push(check(broadcast(scalar, a, b)));
  } else if (list || nonempty) {
    const a = pop();
    need(isList(a));
    if (nonempty) need(a.length > 0);
    s.push(check((list ?? nonempty)!(a)));
  } else {
    const top = pop();
    switch (word) {
      case 'dup':
        s.push(top, top);
        break;
      case 'drop':
        break;
      case 'iota':
        need(!isList(top) && top >= 0 && top <= MAX_LIST);
        s.push(Array.from({ length: top }, (_, i) => i));
        break;
      case 'box':
        need(!isList(top));
        s.push([top]);
        break;
      default: {
        const a = pop();
        if (word === 'swap') s.push(top, a);
        else if (word === 'over') s.push(a, top, a);
        else if (word === 'keep') {
          need(isList(top) && isList(a) && top.length === a.length);
          s.push(a.filter((_, i) => top[i] !== 0));
        } else if (word === 'join') {
          need(isList(top) && isList(a));
          s.push(check([...a, ...top]));
        } else {
          need(!isList(top) && isList(a) && top >= 0);
          if (word === 'at') need(top < a.length);
          s.push(word === 'at' ? a[top]! : word === 'take' ? a.slice(0, top) : a.slice(top));
        }
      }
    }
  }
  need(s.length <= MAX_STACK);
  return s;
}

/** One word on a stack, or null when it fails. */
export function attempt(stack: Value[], word: number): Value[] | null {
  try {
    return step(stack, WORDS[word]!);
  } catch (e) {
    if (e instanceof Invalid) return null;
    throw e;
  }
}

/** The stack after every word. A failing word gets `stack: null` and ends the trace. */
export function trace(prog: number[], xs: number[]): Step[] {
  const out: Step[] = [];
  let stack: Value[] = [[...xs]];
  for (const i of prog) {
    const word = WORDS[i]!;
    const next = attempt(stack, i);
    out.push({ word, stack: next });
    if (!next) break;
    stack = next;
  }
  return out;
}

/** Execute a program on one input list. null means it fails. */
export function run(prog: number[], xs: number[]): Value | null {
  const steps = trace(prog, xs);
  const stack = steps.length ? steps[steps.length - 1]!.stack : [xs];
  if (stack?.length !== 1) return null;
  const out = stack[0]!;
  const vals = isList(out) ? out : [out];
  return vals.length <= MAX_OUT_LEN && vals.every((v) => Math.abs(v) <= MAX_OUT) ? out : null;
}

export const same = (a: Value | null, b: Value | null): boolean => JSON.stringify(a) === JSON.stringify(b);
export const showValue = (v: Value | null): string => (v === null ? '×' : isList(v) ? `[${v.join(' ')}]` : String(v));
