"""Best-first search over execution states, guided by the policy.

A node is a state the interpreter really reached. The next node to open is the one whose path the
policy finds most likely (Levin tree search). Opening a node runs all words on it, so one look of
the network pays for up to 41 executions. States seen before are dropped.
"""

from __future__ import annotations

import heapq
from dataclasses import dataclass

import numpy as np
import torch

from . import state as S
from .lang import MAX_PROG, N_WORDS
from .vm import run_batch


@dataclass
class Found:
    prog: list[int] | None
    opened: int  # states the network looked at
    executed: int  # words executed, failing ones included
    tree: Tree | None = None
    fits: list[tuple[list[int], float]] | None = None  # every fitting program with its cost


def fits(prog, x, xn, y, yn) -> bool:
    out, n = run_batch(np.array([prog]), [len(prog)], x, xn)
    return bool((n[0] == yn).all() and (out[0] == y).all())


class Tree:
    """The search on one task: a queue of reached states, most likely path first."""

    def __init__(self, x, xn, y, yn, max_len: int, more=None, keep: bool = False):
        self.keep, self.fits = keep, []  # keep searching after the first fitting program
        self.more = more  # further shown examples (x, xn, y, yn): the network never sees them
        self.y, self.yn, self.max_len = y, yn, max_len
        self.states, self.path = [S.start(x[None], xn[None])[0]], [()]
        self.heap, self.seen, self.opened = [(0.0, 0)], set(), 0
        self.prog: list[int] | None = None

    def take(self, n: int) -> list[tuple[float, int]]:
        got = [heapq.heappop(self.heap) for _ in range(min(n, len(self.heap)))]
        self.opened += len(got)
        return got

    def detours(self) -> list[tuple[int, ...]]:
        """Programs reached on the way that leave one value: answers to other questions."""
        one = np.flatnonzero(S.depth(np.stack(self.states)) == 1)
        return [self.path[i] for i in one if i]

    def grow(self, got, logp) -> None:
        ids = [i for _, i in got]
        out, parent, op, h, hit = S.expand(np.stack([self.states[i] for i in ids]), self.y, self.yn)
        cost = np.array([c for c, _ in got])[parent] - logp[parent, op]
        for j in sorted(np.flatnonzero(hit), key=lambda j: cost[j]):
            prog = [*self.path[ids[parent[j]]], int(op[j])]
            if self.more is None or fits(prog, *self.more):
                self.fits.append((prog, float(cost[j])))
                self.prog = self.prog or prog
                if not self.keep:
                    return
        for j, k in enumerate(h.tolist()):
            p = self.path[ids[parent[j]]]
            if k in self.seen or len(p) + 1 >= self.max_len:
                continue
            self.seen.add(k)
            self.states.append(out[j].copy())  # a view would keep every dropped state in memory
            self.path.append((*p, int(op[j])))
            heapq.heappush(self.heap, (float(cost[j]), len(self.states) - 1))


@torch.inference_mode()
def solve_many(model, x, xn, y, yn, opened: int = 100, width: int = 8, max_len: int = MAX_PROG,
               doubt: float = 0.0, keep: bool = False):  # fmt: skip
    """Search n tasks side by side. x [n, 4, 6], y [n, 4, 8]. `model` None means no guidance.

    `doubt` is the share of blind guessing mixed into the ratings: it caps what one word can cost.
    Examples beyond the first four only reject programs that fit those four by luck.
    """
    k = S.K
    rest = [a[:, k:] for a in (x, xn, y, yn)]
    more = [tuple(a[i] for a in rest) if x.shape[1] > k else None for i in range(len(x))]
    x, xn, y, yn = x[:, :k], xn[:, :k], y[:, :k], yn[:, :k]
    trees = [Tree(x[i], xn[i], y[i], yn[i], max_len, more[i], keep) for i in range(len(x))]
    live = trees
    while live := [t for t in live if (keep or t.prog is None) and t.heap and t.opened < opened]:
        got = [t.take(min(width, opened - t.opened)) for t in live]
        n = [len(g) for g in got]
        if model is None:
            logp = np.full((sum(n), N_WORDS), -np.log(N_WORDS), np.float32)
        else:
            states = np.stack([t.states[i] for t, g in zip(live, got, strict=True) for _, i in g])
            goal = np.repeat(np.stack([t.y for t in live]), n, 0)
            goal_n = np.repeat(np.stack([t.yn for t in live]), n, 0)
            kind, vals = S.features(states, goal, goal_n)
            logp = model(torch.from_numpy(kind), torch.from_numpy(vals))[0].log_softmax(-1).numpy()
            if doubt:
                logp = np.log((1 - doubt) * np.exp(logp) + doubt / N_WORDS)
        for t, g, p in zip(live, got, np.split(logp, np.cumsum(n)[:-1]), strict=True):
            t.grow(g, p)
    return [Found(t.prog, t.opened, t.opened * N_WORDS, t, t.fits) for t in trees]


def score(model, bench, opened: int = 100, width: int = 1, doubt: float = 0.0,
          shown: int = S.K) -> dict:  # fmt: skip
    """The first program that fits the shown examples must also be right on the hidden ones."""
    k, rows = shown, []
    group = 25 if opened <= 500 else 5  # a tree of 5,000 opened states takes over 100 MB
    for a in range(0, len(bench.names), group):
        i = np.arange(a, min(a + group, len(bench.names)))
        found = solve_many(model, bench.x[i, :k], bench.xn[i, :k], bench.y[i, :k], bench.yn[i, :k],
                           opened, width, doubt=doubt)  # fmt: skip
        for j, f in zip(i, found, strict=True):
            p = np.zeros((1, MAX_PROG), np.int8)
            if f.prog:
                p[0, : len(f.prog)] = f.prog
            right = bool(f.prog) and bool(bench.judge(np.array([j]), p, [len(f.prog)])[1][0])
            rows.append(dict(fits=f.prog is not None, right=right, opened=f.opened, prog=f.prog))
    return dict(solved=float(np.mean([r["right"] for r in rows])), rows=rows)
