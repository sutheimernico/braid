"""Search on after the first fitting program, then choose among all that fit.

uv run python scripts/pick.py dev 500 runs/climb-braid-s0    or: blind
Prints the share solved per choice rule and writes pick-<set>-<budget>.json.
"""

import json
import sys
from pathlib import Path

import numpy as np
import torch

from braid.climb import load
from braid.evaluate import Bench
from braid.gate import pack, random_inputs
from braid.search import solve_many
from braid.vm import run_batch

LAMBDAS = (0.5, 1.0, 2.0, 4.0)


def choices(fits: list, x, xn) -> dict[str, list[int]]:
    """One program per rule. x, xn: fresh inputs without answers, only to compare programs."""
    progs, cost = [p for p, _ in fits], np.array([c for _, c in fits])
    size = np.array([len(p) for p in progs])
    out, n = run_batch(*pack(progs), x, xn)
    same = {}
    for i in range(len(progs)):
        same.setdefault(out[i].tobytes() + n[i].tobytes(), []).append(i)
    best = {"first": 0, "short": min(range(len(progs)), key=lambda i: (size[i], cost[i])),
            "likely": int(cost.argmin())}  # fmt: skip
    for lam in LAMBDAS:
        w = np.exp(-(cost - cost.min()) - lam * (size - size.min()))
        best[f"mix{lam}"] = int(w.argmax())
        group = max(same.values(), key=lambda g: w[g].sum())
        best[f"vote{lam}"] = max(group, key=lambda i: w[i])
    return {k: progs[i] for k, i in best.items()}


def main(name: str, opened: int, src: str) -> None:
    torch.set_num_threads(1)
    bench = Bench.dev() if name == "dev" else Bench()
    blind = src == "blind"
    model = None if blind else load(sorted(Path(src).glob("age*.pt"))[-1])[0]
    rng, rows = np.random.default_rng(0), []
    group = 25 if opened <= 500 else 5
    for a in range(0, len(bench.names), group):
        i = np.arange(a, min(a + group, len(bench.names)))
        found = solve_many(model, bench.x[i, :4], bench.xn[i, :4], bench.y[i, :4], bench.yn[i, :4],
                           opened, 1, keep=True)  # fmt: skip
        for j, f in zip(i, found, strict=True):
            row = dict(fits=len(f.fits))
            if f.fits:
                x, xn = random_inputs(rng, (1, 64))
                for rule, p in choices(f.fits, x[0], xn[0]).items():
                    prog, n = pack([p])
                    row[rule] = int(bench.judge(np.array([j]), prog, n)[1][0])
                every, n = pack([p for p, _ in f.fits])
                row["any"] = int(bench.judge(np.full(len(n), j), every, n)[1].any())
            rows.append(row)
    rules = [k for k in max(rows, key=len) if k != "fits"]
    solved = {k: round(float(np.mean([r.get(k, 0) for r in rows])), 4) for k in rules}
    print(src, name, opened, json.dumps(solved), flush=True)
    path = Path("data") if blind else Path(src)
    (path / f"pick-{name}-{opened}.json").write_text(json.dumps(dict(solved=solved, rows=rows)))


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]), sys.argv[3])
