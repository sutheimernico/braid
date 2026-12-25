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


@dataclass
class Found:
    prog: list[int] | None
    opened: int  # states the network looked at
    executed: int  # words executed, failing ones included
    tree: Tree | None = None


class Tree:
    """The search on one task: a queue of reached states, most likely path first."""

    def __init__(self, x, xn, y, yn, max_len: int):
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
        if hit.any():
            j = min(np.flatnonzero(hit), key=lambda j: cost[j])
            self.prog = [*self.path[ids[parent[j]]], int(op[j])]
            return
        for j, k in enumerate(h.tolist()):
            p = self.path[ids[parent[j]]]
            if k in self.seen or len(p) + 1 >= self.max_len:
                continue
            self.seen.add(k)
            self.states.append(out[j])
            self.path.append((*p, int(op[j])))
            heapq.heappush(self.heap, (float(cost[j]), len(self.states) - 1))


@torch.inference_mode()
def solve_many(model, x, xn, y, yn, opened: int = 100, width: int = 8, max_len: int = MAX_PROG):
    """Search n tasks side by side. x [n, 4, 6], y [n, 4, 8]. `model` None means no guidance."""
    trees = [Tree(x[i], xn[i], y[i], yn[i], max_len) for i in range(len(x))]
    live = trees
    while live := [t for t in live if t.prog is None and t.heap and t.opened < opened]:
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
        for t, g, p in zip(live, got, np.split(logp, np.cumsum(n)[:-1]), strict=True):
            t.grow(g, p)
    return [Found(t.prog, t.opened, t.opened * N_WORDS, t) for t in trees]


def score(model, bench, opened: int = 100, width: int = 8) -> dict:
    """The first program that fits the shown examples must also be right on the hidden ones."""
    k, rows = S.K, []
    for a in range(0, len(bench.names), 25):
        i = np.arange(a, min(a + 25, len(bench.names)))
        found = solve_many(model, bench.x[i, :k], bench.xn[i, :k], bench.y[i, :k], bench.yn[i, :k],
                           opened, width)  # fmt: skip
        for j, f in zip(i, found, strict=True):
            p = np.zeros((1, MAX_PROG), np.int8)
            if f.prog:
                p[0, : len(f.prog)] = f.prog
            right = bool(f.prog) and bool(bench.judge(np.array([j]), p, [len(f.prog)])[1][0])
            rows.append(dict(fits=f.prog is not None, right=right, opened=f.opened, prog=f.prog))
    return dict(solved=float(np.mean([r["right"] for r in rows])), rows=rows)
