"""The self-improvement loop: invent -> gate -> solve -> verify -> learn.

One model plays both roles. INVENT writes a program from nothing; the gate decides whether that
program's behaviour becomes a task. SOLVE sees four input/output examples and writes programs
until time is up. The interpreter is the only teacher: a failed attempt that runs is still a
correct answer to the question "what does *this* program do?", so it is relabelled and learned.
"""

from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import torch

from .gate import Gate, examples
from .lang import MAX_PROG, N_WORDS, show
from .model import Braid, Config
from .muon import Muon
from .tokens import INVENT, encode_task, train_batch
from .vm import run_batch

SHOWN, HIDDEN = 4, 4  # examples the solver sees / examples only the verifier sees


@dataclass(frozen=True)
class Arm:
    """What differs between experimental conditions."""

    proposer: str = "model"  # "model" or "random" (uniform words, uniform length)
    gate: bool = True  # drop trivial, already-known and not-yet-learnable behaviours
    hindsight: bool = True  # learn from failed attempts
    flood: int = 1  # multiplies the number of random proposals


ARMS = {
    "selfplay": Arm(),
    "random": Arm(proposer="random", hindsight=False),
    "flood": Arm(proposer="random", hindsight=False, flood=80),
    "nogate": Arm(gate=False),
}


@dataclass(frozen=True)
class Hyper:
    propose: int = 256  # inventions per iteration
    word_dropout: float = 0.15  # Vocabulary Dropout, arXiv 2604.03472
    tasks: int = 48  # tasks attempted per iteration
    attempts: int = 8  # attempts per task
    batch: int = 256  # solver sequences per gradient step
    invent_batch: int = 256
    steps: int = 2  # gradient steps per iteration
    lr: float = 2e-3
    muon_lr: float = 1e-2
    warmup: int = 50
    ready: float = 0.3  # solve rate at the current length limit that unlocks the next length
    max_known: int = 300_000


class Memory:
    """Every behaviour discovered so far, with the shortest program known to produce it."""

    def __init__(self, cap: int, dedupe: bool):
        self.dedupe = dedupe
        self.progs = np.zeros((cap, MAX_PROG), np.int8)
        self.plen = np.zeros(cap, np.int8)
        self.rate = np.full(cap, np.nan, np.float32)  # last measured solve rate
        self.born = np.zeros(cap, np.int32)
        self.by_len = np.zeros(MAX_PROG + 1, np.float32)
        self.index: dict[bytes, int] = {}
        self.n = 0
        self.shortened = 0

    def add(self, fp: bytes, prog, plen: int, now: int) -> bool:
        """True when the behaviour is new. A shorter program for a known one replaces the old."""
        i = self.index.get(fp) if self.dedupe else None
        if i is not None:
            if plen < self.plen[i]:
                self.progs[i], self.plen[i] = prog, plen
                self.shortened += 1
            return False
        if self.n == len(self.progs):
            return False
        i = self.n
        self.n += 1
        if self.dedupe:
            self.index[fp] = i
        self.progs[i], self.plen[i], self.born[i] = prog, plen, now
        return True

    def measure(self, rows, rate) -> None:
        """Store solve rates and update the running success rate per program length."""
        self.rate[rows] = rate
        for n in np.unique(self.plen[rows]):
            seen = rate[self.plen[rows] == n].mean()
            self.by_len[n] += 0.1 * (seen - self.by_len[n])

    def weight(self, rows) -> np.ndarray:
        """How instructive a behaviour is now. Never attempted: judged by its program length."""
        r = self.rate[rows]
        return frontier(np.where(np.isnan(r), self.by_len[self.plen[rows]], r))

    def pick(self, rng, k: int) -> np.ndarray:
        """Half uniform over everything known, half drawn in proportion to `weight`."""
        pool = rng.integers(0, self.n, 8 * k)
        w = self.weight(pool)
        focus = rng.choice(pool, k // 2, p=w / w.sum())
        return np.concatenate([focus, rng.integers(0, self.n, k - k // 2)])


def frontier(rate):
    """1 where the solver succeeds half the time, 0.02 where it always or never does."""
    return 0.02 + 0.98 * 4 * rate * (1 - rate)


def optimizers(model: Braid, h: Hyper):
    hidden = [p for n, p in model.blocks.named_parameters() if p.ndim == 2]
    ids = {id(p) for p in hidden}
    rest = [p for p in model.parameters() if id(p) not in ids]
    return [
        Muon(hidden, lr=h.muon_lr, weight_decay=0.01),
        torch.optim.AdamW(rest, lr=h.lr, betas=(0.9, 0.98), weight_decay=0.0),
    ]


class Loop:
    def __init__(self, arm: Arm, seed: int, cfg: Config | None = None, h: Hyper | None = None):
        self.arm, self.h, self.seed = arm, h or Hyper(), seed
        torch.manual_seed(seed)
        self.rng = np.random.default_rng(seed)
        self.model = Braid(cfg or Config())
        self.opts = optimizers(self.model, self.h)
        self.gate = Gate()
        self.mem = Memory(self.h.max_known, dedupe=arm.gate)
        self.it = 0
        self.cap = 2 if arm.gate else MAX_PROG  # longest program admitted as a task
        self.decay = 1.0  # learning-rate factor, set by `train`
        self.compute = 0  # tokens through the model: 1 per token read or written, 3 per trained one
        self.programs_run = 0

    # -- the four moves ----------------------------------------------------------------------

    def invent(self):
        """Propose programs. Gated arms get lengths up to the current limit, spread evenly: left
        alone, the inventor keeps to the lengths it has already learned and never reaches new ones.
        """
        h = self.h
        n = h.propose * self.arm.flood
        plen = self.rng.integers(1, self.cap + 1, n).astype(np.int8)
        if self.arm.proposer == "random":
            progs = self.rng.integers(0, N_WORDS, (n, MAX_PROG)).astype(np.int8)
            progs[np.arange(MAX_PROG) >= plen[:, None]] = 0
            return progs, plen
        progs, plen = self.model.sample(
            [[INVENT]], n, word_dropout=h.word_dropout, lengths=plen if self.arm.gate else None
        )
        self.compute += int(plen.sum()) + 1
        return progs, plen

    def admit(self, progs, plen) -> tuple[np.ndarray, dict]:
        """Gate programs into memory. Returns the memory rows of the behaviours that were new."""
        fps, stats = self.gate.check(progs, plen)
        self.programs_run += len(progs)
        if not self.arm.gate:
            # Trivial behaviours pass, benchmark behaviours still never do.
            raw = self.gate.fingerprints(progs, plen)
            fps = [f if f not in self.gate.banned else None for f in raw]
        first, fresh = self.mem.n, 0
        for i, fp in enumerate(fps):
            if fp is not None and plen[i] <= self.cap:
                fresh += self.mem.add(fp, progs[i], int(plen[i]), self.it)
        return np.arange(first, self.mem.n), {**stats, "new": fresh}

    def solve(self, rows):
        """Attempt tasks from memory; returns all attempts and the measured solve rates."""
        h, progs, plen = self.h, self.mem.progs[rows], self.mem.plen[rows]
        x, xn, y, yn, ok = examples(self.rng, progs, plen, SHOWN + HIDDEN)
        rows, x, xn, y, yn = rows[ok], x[ok], xn[ok], y[ok], yn[ok]
        if not len(rows):
            return None
        prompts = [
            encode_task(x[i, :SHOWN], xn[i, :SHOWN], y[i, :SHOWN], yn[i, :SHOWN])
            for i in range(len(rows))
        ]
        tries, tlen = self.model.sample(prompts, h.attempts)
        self.compute += sum(map(len, prompts)) + int(tlen.sum())
        rep = np.repeat(np.arange(len(rows)), h.attempts)
        out, on = run_batch(tries, tlen, x[rep], xn[rep])
        self.programs_run += len(tries)
        hit = (on == yn[rep]).all(1) & (out == y[rep]).all((1, 2))
        rate = hit.reshape(-1, h.attempts).mean(1)
        self.mem.measure(rows, rate)
        return tries, tlen, float(rate.mean()), float((rate > 0).mean())

    def learn(self) -> tuple[float, float]:
        h, mem = self.h, self.mem
        lr = min(1.0, (self.it + 1) / h.warmup) * self.decay
        for opt, base in zip(self.opts, (h.muon_lr, h.lr), strict=True):
            for g in opt.param_groups:
                g["lr"] = base * lr
        solver_loss = inventor_loss = 0.0
        for _ in range(h.steps):
            rows = mem.pick(self.rng, h.batch)
            progs, plen = mem.progs[rows], mem.plen[rows]
            x, xn, y, yn, ok = examples(self.rng, progs, plen, SHOWN)
            keep = np.flatnonzero(ok)
            prompts = [encode_task(x[i], xn[i], y[i], yn[i]) for i in keep]
            order = np.argsort([len(p) for p in prompts])  # similar lengths together
            total = 0.0
            for part in np.array_split(order, 4):
                if not len(part):
                    continue
                r = keep[part]
                ids, tgt = train_batch([prompts[j] for j in part], progs[r], plen[r])
                loss = self.model.loss(torch.from_numpy(ids), torch.from_numpy(tgt))
                loss = loss * len(part) / len(order)
                loss.backward()
                total += loss.item()
                self.compute += 3 * int((ids > 0).sum())
            solver_loss += total / h.steps
            if self.arm.proposer == "model":
                rows = mem.pick(self.rng, h.invent_batch)
                w = mem.weight(rows)
                ids, tgt = train_batch([[INVENT]] * len(rows), mem.progs[rows], mem.plen[rows])
                loss = self.model.loss(
                    torch.from_numpy(ids),
                    torch.from_numpy(tgt),
                    torch.from_numpy(w / w.mean()).float(),
                )
                loss.backward()
                inventor_loss += loss.item() / h.steps
                self.compute += 3 * int((ids > 0).sum())
            torch.nn.utils.clip_grad_norm_(self.model.parameters(), 1.0)
            for opt in self.opts:
                opt.step()
                opt.zero_grad(set_to_none=True)
        return solver_loss, inventor_loss

    def step(self) -> dict:
        """One turn of the loop."""
        progs, plen = self.invent()
        rows, st = self.admit(progs, plen)
        log = {"it": self.it, "new_invented": st["new"], "invalid": st["invalid"] / st["total"],
               "trivial": st["trivial"] / st["total"], "blocked": st["benchmark"],
               "invent_len": float(plen.mean())}  # fmt: skip
        if self.mem.n:
            half = self.h.tasks // 2
            fresh = self.rng.permutation(rows)[:half]
            old = self.mem.pick(self.rng, self.h.tasks - len(fresh))
            res = self.solve(np.unique(np.concatenate([fresh, old])))
            if res:
                tries, tlen, log["rate"], log["any"] = res
                if self.arm.hindsight:
                    _, hs = self.admit(tries, tlen)
                    log["new_hindsight"] = hs["new"]
                    log["blocked"] += hs["benchmark"]
            log["loss"], log["loss_invent"] = self.learn()
            if self.cap < MAX_PROG and self.mem.by_len[self.cap] >= self.h.ready:
                self.cap += 1
        self.it += 1
        log.update(
            known=self.mem.n,
            cap=self.cap,
            shortened=self.mem.shortened,
            by_len=[round(float(v), 3) for v in self.mem.by_len[1:]],
            compute=self.compute,
            programs_run=self.programs_run,
            known_len=float(self.mem.plen[: self.mem.n].mean()) if self.mem.n else 0.0,
        )
        if self.it % 20 == 1 and self.mem.n:
            log["sample"] = [show(p[:n]) for p, n in zip(progs[:4], plen[:4], strict=True)]
        return log


def save(loop: Loop, path: Path) -> None:
    torch.save({"model": loop.model.state_dict(), "config": loop.model.config(), "it": loop.it,
                "compute": loop.compute}, path)  # fmt: skip


def load(path: Path) -> tuple[Braid, dict]:
    d = torch.load(path, weights_only=True)
    model = Braid(Config(**d["config"]))
    model.load_state_dict(d["model"])
    return model.eval(), d


def train(name: str, arm: Arm, seed: int, budget: int, out: Path, evals: int = 16, cfg=None,
          h=None, evaluate=None, save_every: float = 300):  # fmt: skip
    """Run one arm until `budget` compute units are spent, checkpointing on a fixed schedule.

    The full state is written every `save_every` seconds. Calling `train` again with the same
    arguments continues an interrupted run exactly where that state was taken.
    """
    out.mkdir(parents=True, exist_ok=True)
    state, logfile = out / "state.pt", out / "log.jsonl"
    # Early checkpoints are dense: most of the interesting change happens at the start.
    marks = [int(budget * (i / evals) ** 2) for i in range(evals + 1)]
    loop, spent = Loop(arm, seed, cfg, h), 0.0
    meta = dict(name=name, arm=asdict(arm), seed=seed, budget=budget, params=loop.model.n_params(),
                config=loop.model.config(), hyper=asdict(loop.h))  # fmt: skip
    if state.exists():
        if json.loads((out / "meta.json").read_text()) != meta:
            raise ValueError(f"{out} holds an unfinished run with other settings")
        d = torch.load(state, weights_only=False)  # our own file, includes optimizer and memory
        loop, marks, spent = d["loop"], d["marks"], d["seconds"]
        torch.set_rng_state(d["rng"])
        with logfile.open("r+") as f:
            f.truncate(d["log_bytes"])
    else:
        (out / "meta.json").write_text(json.dumps(meta, indent=1))
        logfile.write_text("")
    t0 = saved = time.time()
    with logfile.open("a") as f:
        while marks:
            if loop.compute >= marks[0]:
                while marks and loop.compute >= marks[0]:
                    marks.pop(0)
                save(loop, out / f"ckpt_{loop.it:06d}.pt")
                if evaluate:
                    row = {"eval": evaluate(loop.model), "it": loop.it, "compute": loop.compute,
                           "seconds": round(spent + time.time() - t0)}  # fmt: skip
                    f.write(json.dumps(row) + "\n")
                    f.flush()
                if not marks:
                    break
            # Constant, then linear to a tenth over the last 40 % of the budget.
            loop.decay = min(1.0, 1 - 0.9 * (loop.compute / budget - 0.6) / 0.4)
            f.write(json.dumps(loop.step()) + "\n")
            if time.time() - saved >= save_every:
                f.flush()
                tmp = out / "state.tmp"
                torch.save({"loop": loop, "marks": marks, "rng": torch.get_rng_state(),
                            "seconds": spent + time.time() - t0,
                            "log_bytes": logfile.stat().st_size}, tmp)  # fmt: skip
                tmp.replace(state)  # never leave a half-written state behind
                saved = time.time()
    mem = loop.mem
    np.savez_compressed(out / "memory.npz", progs=mem.progs[: mem.n], plen=mem.plen[: mem.n],
                        rate=mem.rate[: mem.n], born=mem.born[: mem.n])  # fmt: skip
    state.unlink(missing_ok=True)
    return loop
