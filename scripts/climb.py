"""Train the second version: uv run python scripts/climb.py braid --seed 0 --minutes 150

The budget is CPU time of this process, so a pause, a busy machine or a sleeping laptop does not
change what a run gets. State is saved every five minutes and resumed exactly.
"""

import argparse
import json
import os
import time
from dataclasses import asdict
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")

import torch  # noqa: E402

from braid.climb import ARMS, Climb, Hyper, save  # noqa: E402
from braid.evaluate import Bench  # noqa: E402
from braid.policy import PolicyConfig  # noqa: E402
from braid.search import score  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("arm", choices=ARMS)
ap.add_argument("--seed", type=int, default=0)
ap.add_argument("--minutes", type=float, required=True, help="CPU minutes")
ap.add_argument("--evals", type=int, default=16)
ap.add_argument("--opened", type=int, default=50, help="states opened per benchmark task")
ap.add_argument("--out", type=Path)
ap.add_argument("--hyper", type=json.loads, default={}, help="JSON overrides for climb.Hyper")
ap.add_argument("--config", type=json.loads, default={}, help="JSON overrides for PolicyConfig")
a = ap.parse_args()

torch.set_num_threads(1)
out = a.out or Path("runs") / f"climb-{a.arm}-s{a.seed}"
out.mkdir(parents=True, exist_ok=True)
state, log = out / "state.pt", out / "log.jsonl"
bench, dev, total = Bench(), Bench.dev(), a.minutes * 60
# early checkpoints lie closer together: most of the change happens there
marks = [total * (i / (a.evals - 1)) ** 2 for i in range(a.evals)]

if state.exists():
    c, spent, at = torch.load(state, weights_only=False)
else:
    c, spent, at = Climb(ARMS[a.arm], a.seed, PolicyConfig(**a.config), Hyper(**a.hyper)), 0.0, 0
    (out / "config.json").write_text(json.dumps(dict(
        arm=a.arm, seed=a.seed, minutes=a.minutes, params=c.model.n_params(),
        hyper=asdict(c.h), config=c.model.config())))  # fmt: skip


def write(row: dict) -> None:
    with log.open("a") as f:
        f.write(json.dumps(row) + "\n")


def checkpoint() -> None:
    c.model.eval()
    row = dict(eval=at, spent=round(spent), round=c.round, known=c.mem.n, looks=c.looks)
    for name, b in (("bench", bench), ("dev", dev)):
        r = score(c.model, b, a.opened)
        tasks = [[int(x["right"]), int(x["fits"]), x["opened"], x["prog"]] for x in r["rows"]]
        row[name] = dict(solved=r["solved"], tasks=tasks)
    write(row)
    save(c, out / f"age{at:02d}.pt")
    print(a.arm, a.seed, f"{spent / 60:.0f} min", row["bench"]["solved"],
          round(row["dev"]["solved"], 3), c.mem.n, flush=True)  # fmt: skip


def store() -> None:
    tmp = state.with_suffix(".tmp")
    torch.save((c, spent, at), tmp)
    tmp.replace(state)


saved = time.monotonic()
while at < a.evals:
    if spent >= marks[at]:
        checkpoint()
        at += 1
        store()
        continue
    c.decay = max(0.1, 1 - spent / total)
    t = time.process_time()
    row = c.step()
    spent += time.process_time() - t
    write(row | dict(spent=round(spent, 1)))
    if time.monotonic() - saved > 300:
        store()
        saved = time.monotonic()
print("done", a.arm, a.seed, flush=True)
