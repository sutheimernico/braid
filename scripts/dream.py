"""H5: test-time learning on the benchmark tasks a trained model fails, against a frozen control."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch

from braid.dream import DreamCfg, dream
from braid.evaluate import Bench
from braid.lang import MAX_PROG, show
from braid.loop import load


def one(job):
    ckpt, i, seed, learn = job
    torch.set_num_threads(1)
    model, _ = load(ckpt)
    b = Bench()
    r = dream(model, b.x[i], b.xn[i], b.y[i], b.yn[i], seed, DreamCfg(), learn)
    right = False
    if r["prog"]:
        p = np.zeros((1, MAX_PROG), np.int8)
        p[0, : len(r["prog"])] = r["prog"]
        right = bool(b.judge(np.array([i]), p, [len(r["prog"])])[1][0])
    rounds = [{**t, "prog": show(t["prog"])} for t in r["rounds"]]
    return dict(task=b.names[i], seed=seed, learn=learn, right=right, samples=r["samples"],
                prog=show(r["prog"]) if r["prog"] else None, rounds=rounds)  # fmt: skip


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ckpt", type=Path)
    ap.add_argument("--seeds", type=int, default=2)
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--out", type=Path, default=Path("data/dreams.json"))
    a = ap.parse_args()
    model, _ = load(a.ckpt)
    failed = [i for i, t in enumerate(Bench().score(model)["tasks"]) if t == 0]
    jobs = [(a.ckpt, i, s, on) for i in failed for s in range(a.seeds) for on in (True, False)]
    with ProcessPoolExecutor(a.workers) as ex:
        rows = list(ex.map(one, jobs))
    a.out.write_text(json.dumps(dict(ckpt=str(a.ckpt), failed=len(failed), rows=rows)))
    for on in (True, False):
        per_seed = [sum(r["right"] for r in rows if r["learn"] == on and r["seed"] == s)
                    for s in range(a.seeds)]  # fmt: skip
        print("learning" if on else "frozen  ", per_seed, "of", len(failed))
