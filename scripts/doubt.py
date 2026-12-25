"""Choose the share of blind guessing (`doubt`) on the tuning tasks. Never touches the benchmark.

uv run python scripts/doubt.py runs/climb-braid-s0 0,0.1,0.3 50,500
"""

import json
import sys
from pathlib import Path

import torch

from braid.climb import load
from braid.evaluate import Bench
from braid.search import score

torch.set_num_threads(1)
d = Path(sys.argv[1])
model, _ = load(sorted(d.glob("age*.pt"))[-1])
dev = Bench.dev()
with (d / "doubt.jsonl").open("a") as f:
    for doubt in map(float, sys.argv[2].split(",")):
        for n in map(int, sys.argv[3].split(",")):
            row = dict(doubt=doubt, opened=n, solved=score(model, dev, n, doubt=doubt)["solved"])
            print(d.name, row, flush=True)
            f.write(json.dumps(row) + "\n")
