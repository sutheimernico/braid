"""Token layout. The model reads examples and words; it can only ever emit words or END."""

from __future__ import annotations

import numpy as np

from .lang import MAX_OUT, MAX_PROG, N_WORDS

PAD, SOLVE, INVENT, LB, RB, ARROW, SEP, PROG = range(8)
VAL0 = 8 + MAX_OUT  # token of the number 0
WORD0 = 8 + 2 * MAX_OUT + 1
VOCAB = WORD0 + N_WORDS
END = N_WORDS  # index in the output head, which has N_WORDS + 1 classes
N_OUT = N_WORDS + 1


def encode_task(x, xn, y, yn) -> list[int]:
    """`SOLVE [ 3 1 ] -> 4 ; [ 2 2 ] -> 4 ; PROG` for one task (arrays [k, ...])."""
    t = [SOLVE]
    for e in range(len(x)):
        t.append(LB)
        t += [VAL0 + int(v) for v in x[e, : xn[e]]]
        t += [RB, ARROW]
        if yn[e] == -1:
            t.append(VAL0 + int(y[e, 0]))
        else:
            t.append(LB)
            t += [VAL0 + int(v) for v in y[e, : yn[e]]]
            t.append(RB)
        t.append(SEP)
    t.append(PROG)
    return t


def train_batch(prompts, progs, plen):
    """Right-padded inputs and targets; targets are -1 outside the program."""
    width = max(len(p) + int(n) for p, n in zip(prompts, plen, strict=True))
    ids = np.zeros((len(prompts), width), np.int64)
    tgt = np.full((len(prompts), width), -1, np.int64)
    for i, (p, n) in enumerate(zip(prompts, plen, strict=True)):
        m, n = len(p), int(n)
        ids[i, :m] = p
        ids[i, m : m + n] = WORD0 + progs[i, :n].astype(np.int64)
        tgt[i, m - 1 : m - 1 + n] = progs[i, :n]
        tgt[i, m - 1 + n] = END
    return ids, tgt


__all__ = ["encode_task", "train_batch", "MAX_PROG"]
