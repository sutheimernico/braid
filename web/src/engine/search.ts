/**
 * Best-first search over states the interpreter really reached, width 1 as in src/braid/search.py.
 * Opening a state runs all 41 words on it. The cheapest path is opened next; its cost is the summed
 * negative log probability of its words. Without a policy every word costs the same, and the same
 * code is a plain breadth-first search.
 */
import { features } from './features';
import type { Example } from './judge';
import { MAX_PROG, WORDS, attempt, same, type Value } from './lang';
import { softmax, type Policy } from './policy';

export type Opened = {
  /** the words that lead to this state, and its stack for each shown example */
  prog: number[]; stacks: Value[][];
  /** what the policy thinks of the 41 next words; null when searching blind */
  probs: number[] | null;
  /** next words that lead to a state not seen before */
  fresh: number[];
  /** the word that reaches the goal from here */
  hit: number | null;
  /** only when searching on: every word that reaches the goal from here, with the cost of its path */
  hits?: [word: number, cost: number][];
};

type Node = { cost: number; id: number; prog: number[]; stacks: Value[][] };

const before = (a: Node, b: Node) => a.cost < b.cost || (a.cost === b.cost && a.id < b.id);

class Queue {
  private a: Node[] = [];
  push(n: Node) {
    const a = this.a;
    let i = a.push(n) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (!before(n, a[up]!)) break;
      a[i] = a[up]!;
      i = up;
    }
    a[i] = n;
  }
  pop(): Node | undefined {
    const a = this.a;
    const top = a[0];
    const n = a.pop();
    if (!n || !a.length) return top;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= a.length) break;
      if (k + 1 < a.length && before(a[k + 1]!, a[k]!)) k++;
      if (!before(a[k]!, n)) break;
      a[i] = a[k]!;
      i = k;
    }
    a[i] = n;
    return top;
  }
}

/**
 * Yields every opened state; the last one has a `hit` when a program was found.
 * With `keep` the search goes on to the limit and collects every fitting program in `hits`.
 */
export function* search(policy: Policy | null, examples: Example[], limit: number, keep = false): Generator<Opened> {
  const goals = examples.map(([, y]) => y);
  const queue = new Queue();
  const seen = new Set<string>();
  let id = 0;
  queue.push({ cost: 0, id: id++, prog: [], stacks: examples.map(([x]) => [x]) });
  for (let opened = 0; opened < limit; opened++) {
    const node = queue.pop();
    if (!node) return;
    const { prog, stacks } = node;
    const probs = policy && softmax(policy.read(features(stacks, goals)).word);
    const price = (w: number) => node.cost + (probs ? -Math.log(probs[w]!) : 1);

    const children: { w: number; stacks: Value[][] }[] = [];
    let hit: number | null = null;
    const hits: [number, number][] = [];
    for (let w = 0; w < WORDS.length; w++) {
      const next: Value[][] = [];
      for (const s of stacks) {
        const t = attempt(s, w);
        if (!t) break;
        next.push(t);
      }
      if (next.length < stacks.length) continue;
      children.push({ w, stacks: next });
      if (!next.every((s, e) => s.length === 1 && same(s[0]!, goals[e]!))) continue;
      hits.push([w, price(w)]);
      if (hit === null || price(w) < price(hit)) hit = w;
    }
    const fresh: number[] = [];
    if ((hit === null || keep) && prog.length + 1 < MAX_PROG)
      for (const c of children) {
        const key = JSON.stringify(c.stacks);
        if (seen.has(key)) continue;
        seen.add(key);
        fresh.push(c.w);
        queue.push({ cost: price(c.w), id: id++, prog: [...prog, c.w], stacks: c.stacks });
      }
    yield keep ? { prog, stacks, probs, fresh, hit, hits } : { prog, stacks, probs, fresh, hit };
    if (hit !== null && !keep) return;
  }
}

/** The program a finished search found, or null. */
export function foundBy(opened: Opened[]): number[] | null {
  const last = opened[opened.length - 1];
  return last && last.hit !== null ? [...last.prog, last.hit] : null;
}
