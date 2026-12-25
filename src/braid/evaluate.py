"""Benchmark evaluation. Read-only: nothing here updates a model or a memory."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import torch

from .gate import Gate, examples, pack
from .lang import show
from .loop import SHOWN
from .tokens import encode_task
from .vm import run_batch

FROZEN = Path(__file__).with_name("bench.json")


class Bench:
    """100 named tasks with frozen examples: 4 shown, 16 hidden (scripts/freeze_bench.py)."""

    def __init__(self, rows=None):
        rows = json.loads(FROZEN.read_text()) if rows is None else rows
        self.names = [r["name"] for r in rows]
        self.x, self.y = (np.array([r[k] for r in rows], np.int16) for k in ("x", "y"))
        self.xn, self.yn = (np.array([r[k] for r in rows], np.int8) for k in ("xn", "yn"))
        self.prompts = [
            encode_task(
                self.x[i, :SHOWN], self.xn[i, :SHOWN], self.y[i, :SHOWN], self.yn[i, :SHOWN]
            )
            for i in range(len(rows))
        ]

    @classmethod
    def dev(cls) -> Bench:
        """Random held-out behaviours for tuning; also banned from training."""
        gate = Gate()
        x, xn, y, yn, _ = examples(np.random.default_rng(99), *pack(gate.dev), SHOWN + 16)
        names = [show(p) for p in gate.dev]
        return cls([dict(name=n, x=a, xn=b, y=c, yn=d)
                    for n, a, b, c, d in zip(names, x, xn, y, yn, strict=True)])  # fmt: skip

    def judge(self, task_rows, progs, plen):
        """(fits the shown examples, also correct on the hidden ones) per attempt."""
        out, n = run_batch(progs, plen, self.x[task_rows], self.xn[task_rows])
        same = (n == self.yn[task_rows]) & (out == self.y[task_rows]).all(2)
        return same[:, :SHOWN].all(1), same.all(1)

    def score(self, model, k: int = 32, seed: int = 0, rows=None) -> dict:
        """pass@1 = greedy answer. solved@k = first of k samples that fits the shown examples is
        also right on the hidden ones, i.e. the model never sees whether it was right."""
        rows = np.arange(len(self.names)) if rows is None else np.asarray(rows)
        state = torch.get_rng_state()
        torch.manual_seed(seed)
        # A few tasks at a time: the cache of all 100 x 32 sequences would take over a gigabyte.
        chunks = [[self.prompts[i] for i in rows[j : j + 10]] for j in range(0, len(rows), 10)]
        greedy_out = [model.sample(c, 1, greedy=True) for c in chunks]
        sampled = [model.sample(c, k) for c in chunks]
        g, gn = (np.concatenate(a) for a in zip(*greedy_out, strict=True))
        s, sn = (np.concatenate(a) for a in zip(*sampled, strict=True))
        torch.set_rng_state(state)  # evaluating must not change the training run
        _, greedy = self.judge(rows, g, gn)
        fits, right = self.judge(np.repeat(rows, k), s, sn)
        fits, right = fits.reshape(-1, k), right.reshape(-1, k)
        first = fits.argmax(1)
        solved = fits.any(1) & right[np.arange(len(rows)), first]
        tries = np.where(solved, first + 1, 0)
        return {
            "pass1": float(greedy.mean()),
            "solved": float(solved.mean()),
            "k": k,
            "tasks": [int(t) for t in tries],
            "answers": [
                s[i * k + first[i], : sn[i * k + first[i]]].tolist() if fits[i].any() else None
                for i in range(len(rows))
            ],
        }
