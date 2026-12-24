"""Train one arm: uv run python scripts/train.py selfplay --seed 0 --budget 200e6"""

import argparse
import os
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("arm")
ap.add_argument("--seed", type=int, default=0)
ap.add_argument("--budget", type=float, required=True, help="compute units (see loop.py)")
ap.add_argument("--threads", type=int, default=4)
ap.add_argument("--evals", type=int, default=16)
ap.add_argument("--out", type=Path)
a = ap.parse_args()
os.environ["OMP_NUM_THREADS"] = str(a.threads)

import torch  # noqa: E402 (thread count must be set first)

from zopf.evaluate import Bench  # noqa: E402
from zopf.loop import ARMS, train  # noqa: E402

torch.set_num_threads(a.threads)
out = a.out or Path("runs") / f"{a.arm}-s{a.seed}"
b = Bench()
train(a.arm, ARMS[a.arm], a.seed, int(a.budget), out, a.evals, evaluate=b.score)
