/** Asking back, as in src/braid/ask.py: which answer would tell the fitting programs apart best? */
import { run, type Value } from './lang';

/** cost: summed negative log probability of the words, so exp(-cost) is how much the model believes in it */
export type Fit = { prog: number[]; cost: number };
export type Opinion = { value: Value; weight: number; fits: Fit[] };
export type Question = { input: number[]; opinions: Opinion[] };

const byCost = (a: Fit, b: Fit) => a.cost - b.cost;
/** The answer if no more questions were asked. */
export const favourite = (fits: Fit[]): Fit | null => fits.reduce<Fit | null>((a, b) => (a && byCost(a, b) <= 0 ? a : b), null);

/** Small seeded generator, so the same task always leads to the same question. */
function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lists like those of the training: 2 to 6 numbers, a quarter from -9, a third with many repeats. */
export function pool(seed: number, size = 64): number[][] {
  const roll = dice(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(roll() * (hi - lo + 1));
  return Array.from({ length: size }, () => {
    const lo = roll() < 0.25 ? -9 : 0;
    const hi = roll() < 0.33 ? 3 : 9;
    return Array.from({ length: int(2, 6) }, () => int(lo, hi));
  });
}

/** The input with the most evenly split answers, or null when all programs agree on every input. */
export function question(fits: Fit[], inputs: number[][]): Question | null {
  if (fits.length < 2) return null;
  const least = favourite(fits)!.cost;
  let best: { gain: number; input: number[]; groups: Map<string, Opinion & { failed: boolean }> } | null = null;
  for (const input of inputs) {
    const groups = new Map<string, Opinion & { failed: boolean }>();
    let total = 0;
    for (const f of fits) {
      const value = run(f.prog, input);
      const key = JSON.stringify(value);
      const g = groups.get(key) ?? { value: value ?? [], failed: value === null, weight: 0, fits: [] };
      const w = Math.exp(least - f.cost);
      g.weight += w;
      g.fits.push(f);
      total += w;
      groups.set(key, g);
    }
    let gain = 0;
    for (const g of groups.values()) gain -= (g.weight / total) * Math.log(g.weight / total);
    if (gain > 1e-12 && (!best || gain > best.gain)) best = { gain, input, groups };
  }
  if (!best) return null;
  const opinions = [...best.groups.values()].filter((g) => !g.failed).sort((a, b) => b.weight - a.weight)
    .map(({ value, weight, fits: f }) => ({ value, weight, fits: [...f].sort(byCost) }));
  return { input: best.input, opinions };
}
