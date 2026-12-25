"""Learning at test time on one unsolved task.

The model only has the task's shown examples. Each round it writes attempts; if one fits, that is
the answer. If none fits, every attempt that ran is relabelled with what it really computes, the
closest ones are practised most, and a private copy of the weights takes a few gradient steps.
Nothing carries over to other tasks.
"""

from __future__ import annotations

import copy
from dataclasses import dataclass

import numpy as np
import torch

from .gate import random_inputs
from .lang import MAX_PROG
from .loop import SHOWN
from .muon import Muon
from .tokens import encode_task, train_batch
from .vm import OUT_FAIL, run_batch


@dataclass(frozen=True)
class DreamCfg:
    rounds: int = 32
    samples: int = 64
    steps: int = 2
    batch: int = 48
    muon_lr: float = 3e-3
    lr: float = 5e-4
    sharpness: float = 6.0  # how strongly closer attempts are preferred


def closeness(out, n, want, want_n) -> np.ndarray:
    """0..1 per program: share of output positions that match, averaged over the shown examples."""
    size = np.maximum(np.where(n < 0, 1, n), np.where(want_n < 0, 1, want_n))
    same_kind = ((n == -1) == (want_n == -1)) & (n != OUT_FAIL)
    pos = np.arange(out.shape[2])
    both = np.minimum(np.where(n < 0, 1, n), np.where(want_n < 0, 1, want_n))
    hits = ((out == want) & (pos < both[..., None])).sum(2)
    empty = size == 0
    return np.where(same_kind, np.where(empty, 1.0, hits / np.maximum(size, 1)), 0.0).mean(1)


def dream(model, x, xn, y, yn, seed: int, cfg: DreamCfg = DreamCfg(), learn=True):  # noqa: B008
    """Returns dict(program or None, samples, rounds=[...]). `learn=False` is the control."""
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    model = copy.deepcopy(model)
    hidden = [p for p in model.blocks.parameters() if p.ndim == 2]
    ids = {id(p) for p in hidden}
    opts = [
        Muon(hidden, lr=cfg.muon_lr, momentum=0.8),
        torch.optim.AdamW([p for p in model.parameters() if id(p) not in ids], lr=cfg.lr),
    ]
    x, xn, y, yn = x[:SHOWN], xn[:SHOWN], y[:SHOWN], yn[:SHOWN]
    prompt = encode_task(x, xn, y, yn)
    pool: dict[bytes, tuple[np.ndarray, int, float]] = {}
    trace = []
    for r in range(cfg.rounds):
        progs, plen = model.sample([prompt], cfg.samples)
        out, n = run_batch(progs, plen, x, xn)
        fits = (n == yn).all(1) & (out == y).all((1, 2))
        near = closeness(out, n, y[None], yn[None])
        best = int(near.argmax())
        trace.append(
            {"best": float(near[best]), "prog": progs[best, : plen[best]].tolist(),
             "runs": float((n != OUT_FAIL).all(1).mean())}
        )  # fmt: skip
        if fits.any():
            i = int(fits.argmax())
            return {"prog": progs[i, : plen[i]].tolist(), "samples": r * cfg.samples + i + 1,
                    "rounds": trace}  # fmt: skip
        if not learn:
            continue
        for i in np.flatnonzero((n != OUT_FAIL).all(1)):
            key = out[i].tobytes() + n[i].tobytes()
            if key not in pool or plen[i] < pool[key][1]:
                pool[key] = (progs[i], int(plen[i]), float(near[i]))
        if not pool:
            continue
        items = list(pool.values())
        w = np.exp(cfg.sharpness * np.array([v[2] for v in items]))
        for _ in range(cfg.steps):
            pick = rng.choice(len(items), cfg.batch, p=w / w.sum())
            bp = np.stack([items[j][0] for j in pick]).reshape(-1, MAX_PROG)
            bn = np.array([items[j][1] for j in pick], np.int8)
            # Practise on the task's own inputs half the time, on fresh ones otherwise.
            fx, fxn = random_inputs(rng, (cfg.batch, SHOWN))
            own = rng.random(cfg.batch) < 0.5
            fx[own], fxn[own] = x, xn
            fy, fyn = run_batch(bp, bn, fx, fxn)
            ok = np.flatnonzero((fyn != OUT_FAIL).all(1))
            if not len(ok):
                continue
            prompts = [encode_task(fx[i], fxn[i], fy[i], fyn[i]) for i in ok]
            a, t = train_batch(prompts, bp[ok], bn[ok])
            model.loss(torch.from_numpy(a), torch.from_numpy(t)).backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            for o in opts:
                o.step()
                o.zero_grad(set_to_none=True)
    return {"prog": None, "samples": cfg.rounds * cfg.samples, "rounds": trace}
