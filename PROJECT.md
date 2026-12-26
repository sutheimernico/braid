# braid: Project (Source of Truth)

A 375,000 parameter transformer that starts from random weights and learns to program from an interpreter
alone, by rating the next word from the states a search has reached. Portfolio piece for AI/data roles. Honest framing: a small, fully
controlled experiment in self-improvement, not a general coding model.

## Vision & non-negotiables
- No training data, no pretrained weights, no human examples. The interpreter is the only teacher.
- Benchmark behaviours never enter training, in any arm. Enforced in `gate.py` (first
  version) and `climb.Shield` (second), tested.
- Experiments are pre-registered in `docs/experiments.md`; no run is repeated to move a number.
- Baselines are strong on purpose: brute force and unlimited random programs are reported.
- Local and free: CPU only.

## Acceptance criteria
1. Pre-registered arms trained and reported with all seeds.
2. Web page runs the real checkpoints in the browser, engine matches PyTorch in tests.
3. Gate green: `uv run pytest -q`, `uv run ruff check .`, `npm --prefix web run gate`.

## Status
2026-12-25: second version trained and measured, page on real data. H6 to H8 missed, see `docs/experiments.md`.
2026-12-26: public, live on GitHub Pages; asks back when several programs fit (H9, H10 reached, H11 missed).
Latest file in `docs/sessions/` has the details.

## Decisions
- 2026-12-25: from scratch instead of fine-tuning a pretrained model (no GPU; every ability is
  visibly earned).
- 2026-12-25: expert iteration instead of GRPO (cheap verifier, short programs).
- 2026-12-25: own float32 Muon (`torch.optim.Muon` forces bfloat16, emulated on this CPU).

- 2026-12-25: second version. Rate the next word from the reached state and search, instead of writing whole
  programs blind (first version: 6 and 7 of 100, stuck at three words).

- 2026-12-26: ask back instead of retraining. The candidates usually contain a right program; what is missing is information.

## Open inputs (Needs Nico)
- Portfolio entry.
