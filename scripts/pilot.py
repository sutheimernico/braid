"""Choose hyperparameters on held-out random behaviours (never on the benchmark).

uv run python scripts/pilot.py --minutes 20
"""

import argparse
import json
import subprocess
import sys
import time
from dataclasses import replace
from pathlib import Path

SMALL = {"dim": 96, "heads": 4, "layers": 3, "ff": 256}
CORE = {"muon_lr": 2e-2, "lr": 3e-3, "ready": 0.15}
VARIANTS = {
    "core": ("selfplay", SMALL, CORE),
    "muon10": ("selfplay", SMALL, CORE | {"muon_lr": 1e-2, "lr": 2e-3}),
    "muon40": ("selfplay", SMALL, CORE | {"muon_lr": 4e-2, "lr": 5e-3}),
    "ready30": ("selfplay", SMALL, CORE | {"ready": 0.3}),
    "batch128": ("selfplay", SMALL, CORE | {"batch": 128, "invent_batch": 128}),
    "core-flood": ("flood", SMALL, CORE),
}


def run(name: str, minutes: float) -> None:
    import torch

    torch.set_num_threads(1)
    from braid.evaluate import Bench
    from braid.loop import ARMS, Hyper, Loop
    from braid.model import Config

    arm, cfg, hyper = VARIANTS[name]
    loop = Loop(ARMS[arm], 100, replace(Config(), **cfg), replace(Hyper(), **hyper))
    dev, t0, mark = Bench.dev(), time.time(), 120.0
    with Path(f"runs/pilot/{name}.jsonl").open("w") as f:
        while time.time() - t0 < minutes * 60:
            log = loop.step()
            if time.time() - t0 >= mark:
                mark += 120
                s = dev.score(loop.model, 8)
                by = [sum(t > 0 for t in s["tasks"][i : i + 50]) / 50 for i in (0, 50, 100)]
                row = dict(name=name, sec=round(time.time() - t0), it=loop.it, cap=loop.cap,
                           cu=round(loop.compute / 1e6, 1), known=loop.mem.n, by_length=by,
                           solved=round(s["solved"], 3), pass1=round(s["pass1"], 3),
                           invalid=round(log["invalid"], 2), loss=round(log.get("loss", 0), 2),
                           by_len=log["by_len"][:6])  # fmt: skip
                f.write(json.dumps(row) + "\n")
                f.flush()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--minutes", type=float, default=20)
    ap.add_argument("--one")
    ap.add_argument("--only", nargs="*", default=list(VARIANTS))
    a = ap.parse_args()
    Path("runs/pilot").mkdir(parents=True, exist_ok=True)
    if a.one:
        run(a.one, a.minutes)
    else:
        cmd = [sys.executable, __file__, "--minutes", str(a.minutes), "--one"]
        for p in [subprocess.Popen([*cmd, n]) for n in a.only]:
            p.wait()
        for n in a.only:
            print(Path(f"runs/pilot/{n}.jsonl").read_text().splitlines()[-1])
