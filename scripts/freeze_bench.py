"""Draw the benchmark examples once and freeze them in src/braid/bench.json.

Four random examples can be ambiguous ("count zeros" without a zero in sight). A draw is accepted
when shortest-first brute force finds a program that is also right on the hidden examples, or finds
nothing within its budget. That makes tasks well-posed and, if anything, favours brute force.
"""

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from braid import bench
from braid.gate import examples, pack
from braid.lang import MAX_PROG, show
from braid.vm import brute, run_batch

SHOWN, HIDDEN, SEED, DRAWS, BUDGET = 4, 16, 777, 60, 3_000_000
OUT = Path(__file__).resolve().parents[1] / "src/braid/bench.json"


def draw(i):
    progs, plen = pack([bench.programs()[i]])
    rng = np.random.default_rng([SEED, i])
    for d in range(1, DRAWS + 1):  # noqa: B007 (reported below)
        x, xn, y, yn, ok = examples(rng, progs, plen, SHOWN + HIDDEN)
        assert ok[0]
        x, xn, y, yn = x[0], xn[0], y[0], yn[0]
        prog, tried = brute(x[:SHOWN], xn[:SHOWN], y[:SHOWN], yn[:SHOWN], 8, BUDGET)
        if prog is None:
            verdict = "not found"
            break
        p = np.zeros((1, MAX_PROG), np.int8)
        p[0, : len(prog)] = prog
        out, n = run_batch(p, [len(prog)], x, xn)
        if (n[0] == yn).all() and (out[0] == y).all():
            verdict = show(prog)
            break
    else:
        verdict = "AMBIGUOUS"
    print(f"{bench.TASKS[i][0]:48} draws {d:2}  tried {tried:8}  {verdict}", flush=True)
    return dict(name=bench.TASKS[i][0], x=x.tolist(), xn=xn.tolist(), y=y.tolist(), yn=yn.tolist())


if __name__ == "__main__":
    if OUT.exists():
        raise SystemExit("already frozen; the benchmark must not change after the first real run")
    with ThreadPoolExecutor(4) as ex:
        rows = list(ex.map(draw, range(len(bench.TASKS))))
    OUT.write_text(json.dumps(rows, separators=(",", ":")))
