"""Ask back: when several programs fit the examples, ask for the answer that tells them apart.

The search collects every fitting program. Each question is an input without an answer; the task
giver supplies the answer, and programs that disagree with it are dropped.
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np

from .gate import pack
from .vm import OUT_FAIL, run_batch


def split(out, n, weight) -> np.ndarray:
    """Entropy of the weighted answers per input; out [programs, inputs, 8], n without the 8."""
    gain = np.zeros(n.shape[1])
    for q in range(n.shape[1]):
        groups: dict[bytes, float] = {}
        for i, w in enumerate(weight):
            k = n[i, q].tobytes() + out[i, q].tobytes()
            groups[k] = groups.get(k, 0.0) + w
        p = np.array(list(groups.values())) / weight.sum()
        gain[q] = -(p * np.log(p)).sum()
    return gain


def interview(fits: list[tuple[list[int], float]], x, xn, truth: Callable, questions: int,
              rng: np.random.Generator | None = None):  # fmt: skip
    """Best program after 0..questions answers, and how many questions were really asked.

    `fits` holds (program, cost). x, xn is the pool of possible questions. `truth(q)` answers
    question q as (list, length). With `rng` the questions are random instead of chosen.
    Nothing is asked once all programs left agree on the whole pool.
    """
    progs, cost = [p for p, _ in fits], np.array([c for _, c in fits])
    out, n = run_batch(*pack(progs), x, xn)
    left = np.arange(len(progs))
    open_ = np.ones(len(xn), bool)
    pick = lambda: progs[left[cost[left].argmin()]] if len(left) else None  # noqa: E731
    best, asked = [pick()], []
    for _ in range(questions):
        if len(left):
            gain = split(out[left], n[left], np.exp(-(cost[left] - cost[left].min())))
            gain[~open_] = 0
            if gain.max() > 1e-12:
                q = int(gain.argmax() if rng is None else rng.choice(np.flatnonzero(open_)))
                y, yn = truth(q)
                left = left[(n[left, q] == yn) & (out[left, q] == y).all(1)]
                open_[q] = False
                asked.append(q)
        best.append(pick())
    return best, asked


def answers(prog, x, xn):
    """What the hidden program says to every input of the pool, and where it says anything."""
    y, yn = run_batch(*pack([prog]), x, xn)
    return y[0], yn[0], yn[0] != OUT_FAIL
