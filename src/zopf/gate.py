"""Inputs, behaviour fingerprints and the gate that decides what may enter training."""

from __future__ import annotations

import numpy as np

from . import bench
from .lang import MAX_IN_LEN, MAX_OUT_LEN, MAX_PROG, N_WORDS
from .vm import OUT_FAIL, OUT_INT, run_batch

N_PROBES = 48


def random_inputs(rng: np.random.Generator, shape) -> tuple[np.ndarray, np.ndarray]:
    """Lists of 2 to 6 numbers. A quarter span -9..9, the rest 0..9; a third repeat values a lot."""
    shape = tuple(np.atleast_1d(shape))
    n = rng.integers(2, MAX_IN_LEN + 1, shape)
    lo = np.where(rng.random(shape) < 0.25, -9, 0)[..., None]
    hi = np.where(rng.random(shape) < 0.33, 3, 9)[..., None]
    x = rng.integers(lo, hi + 1, (*shape, MAX_IN_LEN))
    x[np.arange(MAX_IN_LEN) >= n[..., None]] = 0
    return x.astype(np.int16), n.astype(np.int8)


def pack(progs) -> tuple[np.ndarray, np.ndarray]:
    """List of programs -> zero-padded [n, MAX_PROG] array and lengths."""
    out = np.zeros((len(progs), MAX_PROG), np.int8)
    for i, p in enumerate(progs):
        out[i, : len(p)] = p
    return out, np.array([len(p) for p in progs], np.int8)


class Gate:
    """Fingerprint a program by what it does on fixed probe inputs.

    Two programs with equal outputs on all probes count as the same behaviour. `check` returns
    the fingerprint, or None for programs that fail somewhere, do nothing, ignore their input,
    or act like a benchmark or tuning task.
    """

    def __init__(self):
        # Fixed forever: changing the probes changes what counts as a benchmark leak.
        self.inputs, self.in_len = random_inputs(np.random.default_rng(20261225), N_PROBES)
        self.banned = set(self.fingerprints(*pack(bench.programs())))
        assert None not in self.banned, "a benchmark task fails on a probe"
        self.dev = self._dev_programs()
        self.banned |= set(self.fingerprints(*pack(self.dev)))

    def _dev_programs(self, per_length: int = 50) -> list[list[int]]:
        """Random behaviours used to tune the method, so the benchmark is never tuned on."""
        rng, out, seen = np.random.default_rng(4242), [], set()
        for length in (2, 3, 4):
            left = per_length
            while left:
                progs = rng.integers(0, N_WORDS, (2000, length)).tolist()
                fps, _ = self.check(*pack(progs))
                for p, fp in zip(progs, fps, strict=True):
                    if left and fp is not None and fp not in seen:
                        seen.add(fp)
                        out.append(p)
                        left -= 1
        return out

    def _run(self, progs, plen):
        out, n = run_batch(progs, plen, self.inputs, self.in_len)
        return out, n, (n != OUT_FAIL).all(1)

    def fingerprints(self, progs, plen) -> list[bytes | None]:
        out, n, ok = self._run(progs, plen)
        return [out[i].tobytes() + n[i].tobytes() if ok[i] else None for i in range(len(progs))]

    def check(self, progs, plen) -> tuple[list[bytes | None], dict[str, int]]:
        out, n, ok = self._run(progs, plen)
        const = (out == out[:, :1]).all((1, 2)) & (n == n[:, :1]).all(1)
        padded = np.zeros((N_PROBES, MAX_OUT_LEN), np.int16)
        padded[:, :MAX_IN_LEN] = self.inputs
        same = (out == padded).all((1, 2)) & (n == self.in_len).all(1)
        res: list[bytes | None] = []
        stats = dict(total=len(progs), invalid=int((~ok).sum()), trivial=0, benchmark=0)
        for i in range(len(progs)):
            fp = None
            if ok[i]:
                if const[i] or same[i]:
                    stats["trivial"] += 1
                else:
                    fp = out[i].tobytes() + n[i].tobytes()
                    if fp in self.banned:
                        stats["benchmark"] += 1
                        fp = None
            res.append(fp)
        return res, stats


def examples(rng, progs, plen, k: int):
    """Fresh examples for each program; retries inputs where the program overflows.

    Returns inputs [n,k,6], in_len, out [n,k,8], out_len, ok [n].
    """
    n = len(progs)
    x, xn = random_inputs(rng, (n, k))
    y, yn = run_batch(progs, plen, x, xn)
    for _ in range(4):
        bad = yn == OUT_FAIL
        if not bad.any():
            break
        x2, xn2 = random_inputs(rng, (n, k))
        y2, yn2 = run_batch(progs, plen, x2, xn2)
        x[bad], xn[bad], y[bad], yn[bad] = x2[bad], xn2[bad], y2[bad], yn2[bad]
    return x, xn, y, yn, (yn != OUT_FAIL).all(1)


__all__ = ["Gate", "examples", "pack", "random_inputs", "OUT_FAIL", "OUT_INT"]
