"""A transformer that reads execution states: one token per example, plus one that decides."""

from __future__ import annotations

from dataclasses import asdict, dataclass

import torch
import torch.nn.functional as F
from torch import nn

from .lang import MAX_PROG, N_WORDS
from .state import TOK, VALS

N_KIND, N_VAL = 19, 202


@dataclass(frozen=True)
class PolicyConfig:
    dim: int = 128
    layers: int = 2
    heads: int = 4
    ff: int = 256
    val: int = 16
    slot: int = 48  # width of one stack slot before the slots of an example are joined


class Layer(nn.Module):
    def __init__(self, c: PolicyConfig):
        super().__init__()
        self.heads = c.heads
        self.n1, self.n2 = nn.RMSNorm(c.dim, eps=1e-6), nn.RMSNorm(c.dim, eps=1e-6)
        self.qkv = nn.Linear(c.dim, 3 * c.dim, bias=False)
        self.out = nn.Linear(c.dim, c.dim, bias=False)
        self.up = nn.Linear(c.dim, c.ff, bias=False)
        self.down = nn.Linear(c.ff, c.dim, bias=False)

    def forward(self, x):
        b, t, d = x.shape
        q, k, v = self.qkv(self.n1(x)).view(b, t, 3, self.heads, d // self.heads).unbind(2)
        y = F.scaled_dot_product_attention(q.transpose(1, 2), k.transpose(1, 2), v.transpose(1, 2))
        x = x + self.out(y.transpose(1, 2).reshape(b, t, d))
        return x + self.down(F.relu(self.up(self.n2(x))))


class Policy(nn.Module):
    """state -> (logits over words, logits over the number of words still needed)."""

    def __init__(self, c: PolicyConfig = PolicyConfig()):  # noqa: B008 (frozen dataclass)
        super().__init__()
        self.c = c
        self.kind = nn.Embedding(N_KIND, c.slot)
        self.val = nn.Embedding(N_VAL, c.val)
        # per position: number embedding, size, equal to the goal here, contained in the goal
        self.read = nn.Linear(VALS * (c.val + 3), c.slot, bias=False)
        self.join = nn.Linear(TOK * c.slot, c.ff, bias=False)
        self.lift = nn.Linear(c.ff, c.dim, bias=False)
        self.cls = nn.Parameter(torch.randn(c.dim) * 0.02)
        self.blocks = nn.ModuleList(Layer(c) for _ in range(c.layers))
        self.norm = nn.RMSNorm(c.dim, eps=1e-6)
        self.word = nn.Linear(c.dim, N_WORDS, bias=False)
        self.left = nn.Linear(c.dim, MAX_PROG, bias=False)
        for name, p in self.named_parameters():
            if p.ndim == 2:
                nn.init.normal_(p, std=0.3 if name == "val.weight" else p.shape[1] ** -0.5)
        for m in (
            self.word,
            self.left,
            *(b.out for b in self.blocks),
            *(b.down for b in self.blocks),
        ):
            nn.init.zeros_(m.weight)

    def config(self) -> dict:
        return asdict(self.c)

    def n_params(self) -> int:
        return sum(p.numel() for p in self.parameters())

    def forward(self, kind, vals):
        b = len(kind)
        kind, vals = kind.long(), vals.long()
        live = (vals > 0).float()
        goal = vals[:, :, -1:]
        same = ((vals == goal) & (vals > 0)).float()
        inside = ((vals[..., None] == goal[..., None, :]) & (vals[..., None] > 0)).any(-1).float()
        size = (vals - 100).clamp(-100, 101).float() / 20 * live
        num = torch.cat([self.val(vals), size[..., None], same[..., None], inside[..., None]], -1)
        x = F.relu(self.read(num.flatten(3)) + self.kind(kind))
        x = self.lift(F.relu(self.join(x.flatten(2))))
        x = torch.cat([self.cls.expand(b, 1, -1), x], 1)
        for block in self.blocks:
            x = block(x)
        h = self.norm(x[:, 0])
        return self.word(h), self.left(h)
