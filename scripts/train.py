"""Train one arm: uv run python scripts/train.py selfplay --seed 0 --budget 200e6"""

import argparse
import json
import os
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("arm")
ap.add_argument("--seed", type=int, default=0)
ap.add_argument("--budget", type=float, required=True, help="compute units (see loop.py)")
ap.add_argument("--threads", type=int, default=4)
ap.add_argument("--evals", type=int, default=16)
ap.add_argument("--out", type=Path)
ap.add_argument("--small", action="store_true", help="tiny model, for development data only")
ap.add_argument("--hyper", type=json.loads, default={}, help="JSON overrides for loop.Hyper")
ap.add_argument("--config", type=json.loads, default={}, help="JSON overrides for model.Config")
a = ap.parse_args()
os.environ["OMP_NUM_THREADS"] = str(a.threads)

import torch  # noqa: E402 (thread count must be set first)

from braid.evaluate import Bench  # noqa: E402
from braid.loop import ARMS, Hyper, train  # noqa: E402
from braid.model import Config  # noqa: E402

torch.set_num_threads(a.threads)
out = a.out or Path("runs") / f"{a.arm}-s{a.seed}"
cfg, h = Config(**a.config), Hyper(**a.hyper)
if a.small:
    cfg, h = Config(96, 3, 4, 256), Hyper(batch=128, invent_batch=128, tasks=32)
train(a.arm, ARMS[a.arm], a.seed, int(a.budget), out, a.evals, cfg, h, Bench().score)
