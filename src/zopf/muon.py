"""Muon in float32.

torch.optim.Muon hardcodes bfloat16 for the Newton-Schulz iteration. Without AVX512-BF16 or AMX
that is emulated and, for this model, costs more than the forward and backward pass together.
Same update rule, native precision; tests/test_model.py compares the two.
"""

from __future__ import annotations

import torch

A, B, C = 3.4445, -4.775, 2.0315


def orthogonalize(g: torch.Tensor, steps: int = 5) -> torch.Tensor:
    tall = g.shape[0] > g.shape[1]
    x = g.T if tall else g
    x = x / x.norm().clamp(min=1e-7)
    for _ in range(steps):
        gram = x @ x.T
        x = torch.addmm(x, torch.addmm(gram, gram, gram, beta=B, alpha=C), x, beta=A)
    return x.T if tall else x


class Muon(torch.optim.Optimizer):
    def __init__(self, params, lr: float, momentum: float = 0.95, weight_decay: float = 0.0):
        super().__init__(params, dict(lr=lr, momentum=momentum, weight_decay=weight_decay))

    @torch.no_grad()
    def step(self, closure=None):
        for group in self.param_groups:
            lr, mu, wd = group["lr"], group["momentum"], group["weight_decay"]
            for p in group["params"]:
                if p.grad is None:
                    continue
                buf = self.state[p].setdefault("buf", torch.zeros_like(p))
                buf.lerp_(p.grad, 1 - mu)
                update = orthogonalize(p.grad.lerp(buf, mu))
                update *= max(1.0, p.shape[0] / p.shape[1]) ** 0.5
                p.mul_(1 - lr * wd).sub_(update, alpha=lr)
