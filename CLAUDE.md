# braid: Arbeitsweise

Globale Regeln (`~/.claude/CLAUDE.md`, `~/private/CLAUDE.md`) gelten. `PROJECT.md` hat Vorrang.

- `src/braid/lang.py` ist die Referenz-Semantik; `vm.c` und `web/src/engine/lang.ts` müssen folgen.
  Änderungen immer an allen drei Stellen, danach Fixtures neu exportieren.
- `src/braid/bench.json` und die Probe-Eingaben in `gate.py` sind eingefroren. Nie ändern.
- Experimente: `docs/experiments.md` ist vorregistriert. Abweichungen nur anhängen.
- Trainingsläufe: `OMP_NUM_THREADS=1` pro Prozess, Parallelität über Seeds. Nie 00:30–03:00.
- `runs/` und `web/public/data` werden nicht committet.
- Gate: `uv run pytest -q`, `uv run ruff check .`, `npm --prefix web run gate`.
