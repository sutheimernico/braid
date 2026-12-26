"""Score with questions: uv run python scripts/ask.py dev 500 runs/climb-braid-s0    or: blind

Writes ask-<set>-<budget>.json. Solved after 0 to 4 questions, chosen by the model or at random.
"""

import json
import sys
from pathlib import Path

import numpy as np
import torch

from braid import bench as tasks
from braid.ask import answers, interview
from braid.climb import load
from braid.evaluate import Bench
from braid.gate import Gate, pack, random_inputs
from braid.search import solve_many

QUESTIONS, POOL = 4, 64


def main(name: str, opened: int, src: str) -> None:
    torch.set_num_threads(1)
    bench = Bench.dev() if name == "dev" else Bench()
    hidden = Gate().dev if name == "dev" else tasks.programs()
    blind = src == "blind"
    model = None if blind else load(sorted(Path(src).glob("age*.pt"))[-1])[0]
    rng, coin, rows = np.random.default_rng(0), np.random.default_rng(1), []
    group = 25 if opened <= 500 else 5
    for a in range(0, len(hidden), group):
        i = np.arange(a, min(a + group, len(hidden)))
        found = solve_many(model, bench.x[i, :4], bench.xn[i, :4], bench.y[i, :4], bench.yn[i, :4],
                           opened, 1, keep=True)  # fmt: skip
        for j, f in zip(i, found, strict=True):
            x, xn = random_inputs(rng, (1, POOL))
            y, yn, ok = answers(hidden[j], x[0], xn[0])
            row = dict(fits=len(f.fits))
            for rule, r in (("chosen", None), ("random", coin)):
                best, asked = [None] * (QUESTIONS + 1), []
                if f.fits:
                    best, asked = interview(f.fits, x[0][ok], xn[0][ok],
                                            lambda q: (y[ok][q], yn[ok][q]), QUESTIONS, r)  # noqa: B023  # fmt: skip
                right = [bool(p) and bool(bench.judge(np.array([j]), *pack([p]))[1][0])
                         for p in best]  # fmt: skip
                row[rule] = dict(right=[int(r) for r in right], asked=len(asked))
            rows.append(row)
    res = {r: [round(float(np.mean([w[r]["right"][q] for w in rows])), 4)
               for q in range(QUESTIONS + 1)] for r in ("chosen", "random")}  # fmt: skip
    res["asked"] = {r: float(np.mean([w[r]["asked"] for w in rows])) for r in ("chosen", "random")}
    print(src, name, opened, json.dumps(res), flush=True)
    path = Path("data") if blind else Path(src)
    (path / f"ask-{name}-{opened}.json").write_text(json.dumps(dict(**res, rows=rows)))


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]), sys.argv[3])
