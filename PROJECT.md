# braid: Project (Source of Truth)

A 1.3 M parameter transformer that starts from random weights, invents its own programming tasks and
teaches itself to solve them. Portfolio piece for AI/data roles. Honest framing: a small, fully
controlled experiment in self-improvement, not a general coding model.

## Vision & non-negotiables
- No training data, no pretrained weights, no human examples. The interpreter is the only teacher.
- Benchmark behaviours never enter training, in any arm. Enforced in `gate.py`, tested.
- Experiments are pre-registered in `docs/experiments.md`; no run is repeated to move a number.
- Baselines are strong on purpose: brute force and unlimited random programs are reported.
- Local and free: CPU only.

## Acceptance criteria
1. Pre-registered arms trained and reported with all seeds.
2. Web page runs the real checkpoints in the browser, engine matches PyTorch in tests.
3. Gate green: `uv run pytest -q`, `uv run ruff check .`, `npm --prefix web run gate`.

## Status
See the latest file in `docs/sessions/`.

## Decisions
- 2026-12-25: from scratch instead of fine-tuning a pretrained model (no GPU; every ability is
  visibly earned).
- 2026-12-25: expert iteration instead of GRPO (cheap verifier, short programs).
- 2026-12-25: own float32 Muon (`torch.optim.Muon` forces bfloat16, emulated on this CPU).

## Open inputs (Needs Nico)
- Git remote, visibility, GitHub Pages, portfolio entry.
