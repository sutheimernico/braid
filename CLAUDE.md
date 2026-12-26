# Braid: working rules

`PROJECT.md` takes precedence.

- `src/braid/lang.py` is the reference semantics; `vm.c` and `web/src/engine/lang.ts` must follow. Change all three together,
  then export the fixtures again (`scripts/export_climb.py`).
- `src/braid/ask.py` and `web/src/engine/ask.ts` implement the same rule. Change both together.
- `src/braid/bench.json` and the probe inputs in `gate.py` are frozen. Never change them.
- `docs/experiments.md` is pre-registered. Commit hypotheses before the run, append deviations, never edit in place.
- Training: `OMP_NUM_THREADS=1` per process.
- `runs/` is never committed. `web/public/data/` is: GitHub Pages builds the demo from it.
- Every push to `main` goes live.
- Gate: `uv run pytest -q`, `uv run ruff check .`, `npm --prefix web run gate`.
