"""The benchmark with eight shown examples instead of four, for trained runs or blind search.

uv run python scripts/eight.py runs/climb-braid-s0     writes eight.json into the run
uv run python scripts/eight.py blind                   writes data/blind_eight.json
"""

import json
import sys
from pathlib import Path

import torch

from braid.climb import load
from braid.evaluate import Bench
from braid.search import score

torch.set_num_threads(1)
blind = sys.argv[1] == "blind"
d = Path(sys.argv[1])
model = None if blind else load(sorted(d.glob("age*.pt"))[-1])[0]
res = {}
for n in (50, 500, 5000):
    r = score(model, Bench(), n, shown=8)
    fits = sum(x["fits"] for x in r["rows"])
    res[str(n)] = dict(solved=r["solved"], fits=fits, tasks=[int(x["right"]) for x in r["rows"]])
    print(d.name, n, r["solved"], fits, flush=True)
Path("data/blind_eight.json" if blind else d / "eight.json").write_text(json.dumps(res))
