"""Blind breadth-first search on the benchmark, by words executed. Writes data/blind.json."""

import json
from pathlib import Path

import numpy as np

from braid import state as S
from braid.evaluate import Bench
from braid.gate import pack

OPENED = [50, 500, 5000]  # states; each one runs all 41 words

res = {}
for name, b in (("bench", Bench()), ("dev", Bench.dev())):
    for n in OPENED:
        right = []
        for i in range(len(b.names)):
            prog, _ = S.bfs(b.x[i, :4], b.xn[i, :4], b.y[i, :4], b.yn[i, :4], n * 41)
            right.append(bool(prog) and bool(b.judge(np.array([i]), *pack([prog]))[1][0]))
        res[f"{name}@{n}"] = dict(solved=float(np.mean(right)), tasks=[int(r) for r in right])
        print(name, n, res[f"{name}@{n}"]["solved"], flush=True)
Path("data/blind.json").write_text(json.dumps(res))
