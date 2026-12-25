"""Search teaches the policy, the policy guides the search.

One round: propose programs -> shield -> solve known tasks by search -> keep the shortest program
per behaviour -> learn the next word from every state on the way. The search pays twice: it finds
shorter programs for known tasks, and every detour that leaves one value is the answer to another
question, so it becomes a new task with its solution. Nothing else supervises the model.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from . import bench
from . import state as S
from .evaluate import Bench
from .gate import Gate, pack, random_inputs
from .lang import MAX_PROG, N_WORDS
from .muon import Muon
from .policy import Policy, PolicyConfig
from .search import solve_many
from .vm import OUT_FAIL, run_batch

BLOCK = 2  # benchmark tasks of up to this many words are building blocks


@dataclass(frozen=True)
class Arm:
    search: bool = True  # learn from the search: shorter programs and detours
    invent: float = 0.5  # share of proposals written by the model, the rest is random


ARMS = {"braid": Arm(), "noinvent": Arm(invent=0.0), "nosearch": Arm(search=False, invent=0.0)}


@dataclass(frozen=True)
class Hyper:
    propose: int = 1024
    longest: int = 7  # words per proposed program
    tasks: int = 48  # tasks searched per round
    opened: int = 32  # states opened per task
    detours: int = 1024  # detours turned into tasks per search round
    steps: int = 6
    batch: int = 256  # states per gradient step
    muon_lr: float = 2e-2
    lr: float = 3e-3
    blank: float = 0.15  # share of rows without a goal: the inventor's training
    warmup: int = 50
    max_known: int = 1_000_000


def key(fp: bytes) -> bytes:
    return hashlib.blake2b(fp, digest_size=12).digest()


class Shield:
    """Keeps every benchmark and tuning task out of training, stricter than `Gate` alone.

    Every state on the way is a training example, so the rest of a program from a single value
    onwards is a task of its own. A program is therefore dropped when it, or any such rest, is
    right on a protected task. Tasks of one or two words are only protected as whole programs:
    their words have to appear somewhere for the language to be learnable at all.
    """

    def __init__(self):
        self.gate = Gate()
        exam, dev = Bench(), Bench.dev()
        cat = lambda f: np.concatenate([getattr(exam, f), getattr(dev, f)])  # noqa: E731
        self.x, self.xn, self.y, self.yn = (cat(f) for f in ("x", "xn", "y", "yn"))
        size = [len(p) for p in bench.programs()] + [len(p) for p in self.gate.dev]
        self.hard = np.array(size) > BLOCK

    def right_on(self, progs, plen) -> np.ndarray:
        """[n, tasks]: programs that pass all 20 examples of a protected task."""
        out, n = run_batch(progs, plen, self.x[:, 0], self.xn[:, 0])
        hit = (n == self.yn[None, :, 0]) & (out == self.y[None, :, 0]).all(2)
        i, j = np.nonzero(hit)
        if len(i):
            out, n = run_batch(progs[i], plen[i], self.x[j], self.xn[j])
            hit[i, j] = ((n == self.yn[j]) & (out == self.y[j]).all(2)).all(1)
        return hit

    def check(self, progs, plen) -> list[bytes | None]:
        """Behaviour key per program, or None when it must not become a task."""
        fps, _ = self.gate.check(progs, plen)
        live = np.flatnonzero([f is not None for f in fps])
        if not len(live):
            return [None] * len(fps)
        bad = np.zeros(len(fps), bool)
        bad[live] = self.right_on(progs[live], plen[live]).any(1)
        rests, owner = [], []
        for i in live:
            for t in range(1, int(plen[i]) - 1):
                rests.append(progs[i, t : plen[i]])
                owner.append(i)
        if rests:
            r, rn = pack([p.tolist() for p in rests])
            bad[np.array(owner)[self.right_on(r, rn)[:, self.hard].any(1)]] = True
        return [None if f is None or b else key(f) for f, b in zip(fps, bad, strict=True)]


class Memory:
    def __init__(self, cap: int):
        self.progs = np.zeros((cap, MAX_PROG), np.int8)
        self.plen = np.zeros(cap, np.int8)
        self.tried = np.zeros(cap, np.int16)
        self.solved = np.zeros(cap, np.int16)
        self.index: dict[bytes, int] = {}
        self.n = self.shortened = self.saved = 0
        self.best: tuple[list[int], list[int]] | None = None  # largest shortcut since last asked

    def add(self, k: bytes, prog, plen: int) -> bool:
        i = self.index.get(k)
        if i is None:
            if self.n == len(self.progs):
                return False
            i = self.index[k] = self.n
            self.n += 1
            self.progs[i], self.plen[i] = prog, plen
            return True
        if plen < self.plen[i]:
            self.shortened += 1
            gain = int(self.plen[i]) - plen
            self.saved += gain
            if self.best is None or gain > len(self.best[0]) - len(self.best[1]):
                self.best = (self.progs[i, : self.plen[i]].tolist(), list(map(int, prog[:plen])))
            self.progs[i], self.plen[i] = prog, plen
        return False


class Climb:
    def __init__(
        self, arm: Arm, seed: int, cfg: PolicyConfig | None = None, h: Hyper | None = None
    ):
        self.arm, self.h = arm, h or Hyper()
        torch.manual_seed(seed)
        self.rng = np.random.default_rng(seed)
        self.model = Policy(cfg or PolicyConfig())
        parts = (self.model.blocks, self.model.join, self.model.lift)
        hidden = [p for m in parts for p in m.parameters() if p.ndim == 2]
        ids = {id(p) for p in hidden}
        self.opts = [
            Muon(hidden, lr=self.h.muon_lr, weight_decay=0.01),
            torch.optim.AdamW([p for p in self.model.parameters() if id(p) not in ids],
                              lr=self.h.lr, betas=(0.9, 0.98), weight_decay=0.0),
        ]  # fmt: skip
        self.shield, self.mem = Shield(), Memory(self.h.max_known)
        self.round, self.updates, self.decay = 0, 0, 1.0
        self.looks = 0  # states through the network: 1 per state read, 3 per state learned

    def inputs(self, n: int):
        return random_inputs(self.rng, (n, S.K))

    @torch.inference_mode()
    def invent(self, n: int):
        """The policy without a goal writes programs; the interpreter only offers words that run."""
        x, xn = self.inputs(n)
        want = self.rng.integers(1, self.h.longest + 1, n)
        progs = np.zeros((n, MAX_PROG), np.int8)
        states, alive = S.start(x, xn), np.arange(n)
        y, yn = np.zeros((n, S.K, 8), np.int16), np.zeros((n, S.K), np.int8)
        for t in range(self.h.longest):
            alive = alive[want[alive] > t]
            if not len(alive):
                break
            kind, vals = S.features(states[alive], y[alive], yn[alive])
            kind[:, :, -1], vals[:, :, -1] = 0, 0
            logits = self.model(torch.from_numpy(kind), torch.from_numpy(vals))[0].numpy()
            self.looks += len(alive)
            out, parent, op, _, _ = S.expand(states[alive], y[0], yn[0])
            left = want[alive][parent] - t - 1
            ok = S.depth(out) - 1 <= left  # must still shrink to one value
            g = np.full(logits.shape, -np.inf)
            g[parent[ok], op[ok]] = (logits + self.rng.gumbel(size=logits.shape))[
                parent[ok], op[ok]
            ]
            pick = g.argmax(1)
            has = np.isfinite(g.max(1))
            row = np.full((len(alive), N_WORDS), -1)
            row[parent, op] = np.arange(len(op))
            progs[alive[has], t] = pick[has]
            states[alive[has]] = out[row[np.flatnonzero(has), pick[has]]]
            want[alive[~has]] = 0
            alive = alive[has]
        keep = want > 0
        return progs[keep], want[keep].astype(np.int8)

    def propose(self):
        n = int(self.h.propose * self.arm.invent) if self.round >= 20 else 0
        x, xn = self.inputs(self.h.propose - n)
        plen = self.rng.integers(1, self.h.longest + 1, len(x)).astype(np.int8)
        progs, ok = S.random_programs(int(self.rng.integers(1 << 62)), x, xn, plen)
        progs, plen = progs[ok], plen[ok]
        fresh = self.admit(progs, plen)
        made = 0
        if n:
            made = self.admit(*self.invent(n))
        return fresh, made

    def admit(self, progs, plen) -> int:
        if not len(progs):
            return 0
        keys = self.shield.check(progs, plen)
        return sum(
            self.mem.add(k, p, int(n)) for k, p, n in zip(keys, progs, plen, strict=True) if k
        )

    def pick(self, n: int) -> np.ndarray:
        """Half uniform, half recent: new behaviours are the longer and stranger ones."""
        recent = max(0, self.mem.n - 20_000)
        return np.concatenate([self.rng.integers(0, self.mem.n, n // 2),
                               self.rng.integers(recent, self.mem.n, n - n // 2)])  # fmt: skip

    def search(self) -> dict:
        rows = np.unique(self.pick(self.h.tasks))
        x, xn = self.inputs(len(rows))
        y, yn = run_batch(self.mem.progs[rows], self.mem.plen[rows], x, xn)
        ok = (yn != OUT_FAIL).all(1)
        rows, x, xn, y, yn = rows[ok], x[ok], xn[ok], y[ok], yn[ok]
        self.model.eval()
        found = solve_many(self.model, x, xn, y, yn, self.h.opened)
        self.looks += sum(f.opened for f in found)
        hit = np.array([f.prog is not None for f in found])
        self.mem.tried[rows] += 1
        self.mem.solved[rows] += hit
        before, self.mem.best = self.mem.shortened, None
        if hit.any() and self.arm.search:
            self.admit(*pack([f.prog for f in found if f.prog]))
        new = 0
        if self.arm.search and self.h.detours:
            paths = [p for f in found for p in f.tree.detours()]
            pick = self.rng.permutation(len(paths))[: self.h.detours]
            new = self.admit(*pack([paths[i] for i in pick])) if len(pick) else 0
        plen = self.mem.plen[rows]
        return dict(rate=float(hit.mean()), shorter=self.mem.shortened - before, best=self.mem.best, detours=new,
                    by_len=[round(float(hit[plen == n].mean()), 2) if (plen == n).any() else None
                            for n in range(1, 8)])  # fmt: skip

    def learn(self) -> float:
        h, total = self.h, 0.0
        rows = self.pick(int(h.steps * h.batch / 3.5) + 64)
        x, xn = self.inputs(len(rows))
        kind, vals, word, left = S.trace(self.mem.progs[rows], self.mem.plen[rows], x, xn)
        order = self.rng.permutation(len(word))
        steps = min(h.steps, len(word) // h.batch)
        for s in range(steps):
            i = order[s * h.batch : (s + 1) * h.batch]
            k, v = kind[i], vals[i]
            b = int(h.blank * h.batch)
            k[:b, :, -1], v[:b, :, -1] = 0, 0  # the inventor's rows never see the goal
            w, rest = self.model(torch.from_numpy(k), torch.from_numpy(v))
            loss = F.cross_entropy(w, torch.from_numpy(word[i]).long())
            aux = F.cross_entropy(rest[b:], torch.from_numpy(left[i[b:]]).long() - 1)
            (loss + 0.2 * aux).backward()
            torch.nn.utils.clip_grad_norm_(self.model.parameters(), 1.0)
            f = min(1.0, (self.updates + 1) / h.warmup) * self.decay
            for opt, base in zip(self.opts, (h.muon_lr, h.lr), strict=True):
                for g in opt.param_groups:
                    g["lr"] = base * f
                opt.step()
                opt.zero_grad(set_to_none=True)
            self.updates += 1
            self.looks += 3 * h.batch
            total += loss.item()
        return total / max(1, steps)

    def step(self) -> dict:
        fresh, made = self.propose()
        log = dict(round=self.round, fresh=fresh, invented=made)
        if self.round % 2 == 0:
            log |= self.search()
        log["loss"] = self.learn()
        self.round += 1
        m = self.mem
        return log | dict(known=m.n, shortened=m.shortened, saved=m.saved, looks=self.looks,
                          mean_len=float(m.plen[: m.n].mean()))  # fmt: skip


def save(c: Climb, path: Path) -> None:
    torch.save(dict(model=c.model.state_dict(), config=c.model.config(), round=c.round,
                    looks=c.looks), path)  # fmt: skip


def load(path: Path) -> tuple[Policy, dict]:
    d = torch.load(path, weights_only=True)
    m = Policy(PolicyConfig(**d["config"]))
    m.load_state_dict(d["model"])
    return m.eval(), d
