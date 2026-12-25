"""Score the last checkpoint of a run at several search budgets: writes final.json into the run.

The largest budget is measured on the benchmark only.
"""

import json
import sys
from pathlib import Path

import torch

from braid.climb import load
from braid.evaluate import Bench
from braid.search import score

torch.set_num_threads(1)
for d in map(Path, sys.argv[1:]):
    model, info = load(sorted(d.glob("age*.pt"))[-1])
    res = dict(round=info["round"], looks=info["looks"])
    for name, b in (("bench", Bench()), ("dev", Bench.dev())):
        res[name] = {}
        for n in (10, 50, 500, 5000)[: 4 if name == "bench" else 3]:
            r = score(model, b, n)
            res[name][str(n)] = dict(solved=r["solved"], tasks=[int(x["right"]) for x in r["rows"]])
            print(d.name, name, n, r["solved"], flush=True)
    (d / "final.json").write_text(json.dumps(res))
