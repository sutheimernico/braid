/** Parsing and validating the visitor's own examples. */
import { MAX_IN_LEN, MAX_OUT, MAX_OUT_LEN, MIN_IN_LEN, type Value } from '../engine/lang';

export type Problem = 'empty' | 'chars' | 'length' | 'range' | 'outLength';
type Result<T> = { value: T } | { problem: Problem };

function numbers(text: string): Result<number[]> {
  const t = text.replace(/[−–]/g, '-').trim();
  if (!t) return { problem: 'empty' };
  const parts = t.split(/[\s,;]+/).filter(Boolean);
  if (!parts.every((p) => /^-?\d+$/.test(p))) return { problem: 'chars' };
  const value = parts.map((p) => Number(p) + 0);
  return value.every((v) => Math.abs(v) <= MAX_OUT) ? { value } : { problem: 'range' };
}

const bare = (text: string) => text.trim().replace(/^\[(.*)\]$/s, '$1');

export function parseInput(text: string): Result<number[]> {
  const r = numbers(bare(text));
  if ('problem' in r) return r;
  return r.value.length >= MIN_IN_LEN && r.value.length <= MAX_IN_LEN ? r : { problem: 'length' };
}

/** One bare number is a number; brackets or several numbers make a list. */
export function parseOutput(text: string): Result<Value> {
  const list = /^\s*\[.*\]\s*$/s.test(text);
  if (list && !bare(text).trim()) return { value: [] };
  const r = numbers(bare(text));
  if ('problem' in r) return r;
  if (r.value.length > MAX_OUT_LEN) return { problem: 'outLength' };
  return { value: list || r.value.length > 1 ? r.value : r.value[0]! };
}

export const format = (v: Value): string =>
  typeof v === 'number' ? String(v) : v.length > 1 ? v.join(' ') : `[${v.join(' ')}]`;
