"""A small decoder-only transformer: RMSNorm, rotary positions, SwiGLU, KV-cached sampling."""

from __future__ import annotations

from dataclasses import asdict, dataclass

import torch
import torch.nn.functional as F
from torch import nn

from .lang import MAX_PROG
from .tokens import END, N_OUT, VOCAB, WORD0


@dataclass(frozen=True)
class Config:
    dim: int = 128
    layers: int = 4
    heads: int = 4
    ff: int = 344


def rope(positions, head_dim: int):
    freq = 10_000 ** (-torch.arange(0, head_dim, 2, dtype=torch.float32) / head_dim)
    a = positions[..., None].float() * freq
    return a.cos(), a.sin()


def rotate(x, cos, sin):
    a, b = x.chunk(2, -1)
    return torch.cat([a * cos - b * sin, a * sin + b * cos], -1)


class Block(nn.Module):
    def __init__(self, c: Config):
        super().__init__()
        self.heads = c.heads
        self.n1, self.n2 = nn.RMSNorm(c.dim, eps=1e-6), nn.RMSNorm(c.dim, eps=1e-6)
        self.qkv = nn.Linear(c.dim, 3 * c.dim, bias=False)
        self.out = nn.Linear(c.dim, c.dim, bias=False)
        self.up = nn.Linear(c.dim, 2 * c.ff, bias=False)
        self.down = nn.Linear(c.ff, c.dim, bias=False)

    def forward(self, x, cos, sin, mask=None, past=None):
        b, t, d = x.shape
        q, k, v = self.qkv(self.n1(x)).view(b, t, 3, self.heads, d // self.heads).unbind(2)
        q, k, v = q.transpose(1, 2), k.transpose(1, 2), v.transpose(1, 2)
        q, k = rotate(q, cos, sin), rotate(k, cos, sin)
        if past is not None:
            k, v = torch.cat([past[0], k], 2), torch.cat([past[1], v], 2)
        y = F.scaled_dot_product_attention(q, k, v, attn_mask=mask, is_causal=mask is None)
        x = x + self.out(y.transpose(1, 2).reshape(b, t, d))
        a, g = self.up(self.n2(x)).chunk(2, -1)
        return x + self.down(a * F.silu(g)), (k, v)


class Braid(nn.Module):
    def __init__(self, c: Config = Config()):  # noqa: B008 (frozen dataclass)
        super().__init__()
        self.c = c
        self.emb = nn.Embedding(VOCAB, c.dim)
        self.blocks = nn.ModuleList(Block(c) for _ in range(c.layers))
        self.norm = nn.RMSNorm(c.dim, eps=1e-6)
        self.head = nn.Linear(c.dim, N_OUT, bias=False)
        for name, p in self.named_parameters():
            if p.ndim == 2:
                nn.init.normal_(p, std=0.02)
                if name.endswith(("out.weight", "down.weight")) or name == "head.weight":
                    nn.init.zeros_(p)  # uniform output distribution at birth

    def n_params(self) -> int:
        return sum(p.numel() for p in self.parameters())

    def config(self) -> dict:
        return asdict(self.c)

    def forward(self, ids):
        """Training pass on right-padded ids; returns hidden states."""
        pos = torch.arange(ids.shape[1])
        cos, sin = rope(pos, self.c.dim // self.c.heads)
        x = self.emb(ids)
        for b in self.blocks:
            x, _ = b(x, cos, sin)
        return self.norm(x)

    def loss(self, ids, tgt, weight=None):
        """Mean over sequences of the summed token loss, optionally weighted per sequence."""
        rows, cols = (tgt >= 0).nonzero(as_tuple=True)
        logits = self.head(self(ids)[rows, cols])
        ce = F.cross_entropy(logits, tgt[rows, cols], reduction="none")
        if weight is not None:
            ce = ce * weight[rows]
        return ce.sum() / len(rows)

    @torch.inference_mode()
    def sample(
        self, prompts, k: int, temperature=1.0, word_dropout=0.0, greedy=False, lengths=None
    ):
        """k programs per prompt. Returns programs [n*k, MAX_PROG] (int8) and lengths.

        A program that never ends gets length MAX_PROG; it is executed like any other. `lengths`
        fixes the length of every program, the model then only chooses the words.
        """
        n, width = len(prompts), max(map(len, prompts))
        ids = torch.zeros(n, width, dtype=torch.long)
        live = torch.zeros(n, width, dtype=torch.bool)
        for i, p in enumerate(prompts):  # left padding keeps the last token aligned
            ids[i, width - len(p) :] = torch.tensor(p)
            live[i, width - len(p) :] = True
        head_dim = self.c.dim // self.c.heads
        causal = torch.ones(width, width, dtype=torch.bool).tril()
        mask = (causal & live[:, None, :]) | torch.eye(width, dtype=torch.bool)
        cos, sin = rope(torch.arange(width), head_dim)
        x, cache = self.emb(ids), []
        for b in self.blocks:
            x, kv = b(x, cos, sin, mask[:, None])
            cache.append(tuple(t.repeat_interleave(k, 0) for t in kv))
        logits = self.head(self.norm(x[:, -1])).repeat_interleave(k, 0)
        live = live.repeat_interleave(k, 0)
        m = n * k
        ban = torch.zeros(m, N_OUT, dtype=torch.bool)
        if word_dropout:
            ban = torch.rand(m, N_OUT) < word_dropout
            ban[:, END] = False
        out = torch.zeros(m, MAX_PROG, dtype=torch.int8)
        plen = torch.full((m,), MAX_PROG, dtype=torch.long)
        rows = torch.arange(m)  # sequences still being written
        want = None if lengths is None else torch.as_tensor(lengths, dtype=torch.long)
        for t in range(MAX_PROG):
            step = logits.masked_fill(ban[rows], -torch.inf)
            if t == 0:
                step[:, END] = -torch.inf  # the empty program is never an answer
            if want is not None:
                step[want[rows] > t, END] = -torch.inf
            if greedy:
                tok = step.argmax(-1)
            else:
                tok = torch.multinomial(F.softmax(step / temperature, -1), 1)[:, 0]
            if want is not None:
                tok[want[rows] == t] = END
            done = tok == END
            plen[rows[done]] = t
            keep = ~done
            rows, tok = rows[keep], tok[keep]
            out[rows, t] = tok.to(torch.int8)
            if t == MAX_PROG - 1 or not len(rows):
                break
            if done.any():
                cache = [(a[keep], b[keep]) for a, b in cache]
            live = torch.cat([live[keep], torch.ones(len(rows), 1, dtype=torch.bool)], 1)
            cos, sin = rope(torch.tensor([width + t]), head_dim)
            x = self.emb(tok + WORD0)[:, None]
            for i, b in enumerate(self.blocks):
                x, cache[i] = b(x, cos, sin, live[:, None, None], cache[i])
            logits = self.head(self.norm(x[:, 0]))
        return out.numpy(), plen.to(torch.int8).numpy()
