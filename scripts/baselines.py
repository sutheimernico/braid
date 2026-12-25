"""Reference points on the benchmark: blind sampling and shortest-first brute force."""

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from braid.evaluate import Bench
from braid.lang import MAX_PROG, N_WORDS
from braid.loop import SHOWN
from braid.vm import brute

BUDGET = 30_000_000
b = Bench()


def search(i):
    prog, tried = brute(b.x[i, :SHOWN], b.xn[i, :SHOWN], b.y[i, :SHOWN], b.yn[i, :SHOWN], 8, BUDGET)
    right = False
    if prog:
        p = np.zeros((1, MAX_PROG), np.int8)
        p[0, : len(prog)] = prog
        right = bool(b.judge(np.array([i]), p, [len(prog)])[1][0])
    return {"task": b.names[i], "prog": prog, "tried": tried, "right": right}


def blind(k, rng, longest=MAX_PROG):
    """solved@k for uniformly random programs, length uniform 1..longest."""
    n = len(b.names)
    plen = rng.integers(1, longest + 1, n * k).astype(np.int8)
    progs = rng.integers(0, N_WORDS, (n * k, MAX_PROG)).astype(np.int8)
    fits, right = b.judge(np.repeat(np.arange(n), k), progs, plen)
    fits, right = fits.reshape(n, k), right.reshape(n, k)
    return float((fits.any(1) & right[np.arange(n), fits.argmax(1)]).mean())


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as ex:
        rows = list(ex.map(search, range(len(b.names))))
    rng = np.random.default_rng(0)
    res = {
        "budget": BUDGET,
        "brute": rows,
        "blind": {k: float(np.mean([blind(k, rng) for _ in range(5)])) for k in (32, 2048)},
        # Added after the review: guessing only short programs is the stronger blind baseline.
        "blind_short": {
            k: float(np.mean([blind(k, rng, 2) for _ in range(5)])) for k in (32, 2048)
        },
    }
    Path("data").mkdir(exist_ok=True)
    Path("data/baselines.json").write_text(json.dumps(res, indent=1))
    found = [r for r in rows if r["right"]]
    print("brute force right:", len(found), "median tried:", np.median([r["tried"] for r in found]))
    print("unsolved or wrong:", [r["task"] for r in rows if not r["right"]])
    print("blind:", res["blind"], "at most 2 words:", res["blind_short"])
