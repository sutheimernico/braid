# 2026-12-25: second version trained, measured and on the page

## State
- Branch `feat/v1`, no remote, nothing published.
- Page: `npm --prefix web run dev`, http://127.0.0.1:5211/
- Trained runs are in `runs/climb-{braid,nosearch}-s{0,1}/` (git-ignored, exist only on this laptop).
- `web/public/data/` (6 MB, final data) is not in git either. A fresh clone shows no page until the export script has run.

## Done
- Replaced the first version (6 and 7 of 100): the network rates the next word from the reached state, a search uses the ratings.
- Four main runs of 120 CPU minutes, scored at 10, 50, 500 and 5,000 opened states.
- Follow-ups: a share of blind guessing (no gain, not used) and eight shown examples (clear gain, exploratory).
- Page on real data, with a switch between four and eight examples.

## Result
52 and 54 of 100 with 50 opened states, blind search 36. H6 (narrowly), H7 and H8 missed. Learning from its own search showed no
measurable gain. Table and deviations: `docs/experiments.md`.

## Decisions
- The page shows run `braid` 0, fixed before the runs, although `braid` 1 scored higher.
- Eight examples are shown as an extra measurement and never replace the registered one.

## Open
- Needs Nico: git remote, visibility, GitHub Pages, portfolio entry. The code link on the page is a placeholder until then.
- Before publishing: commit or build `web/public/data/`, run the publish checklist in `~/private/CLAUDE.md`, add a LICENSE.
- Not tested: real phone, Safari, Firefox, screen reader.
- Ideas, not started: let the network see eight examples; more seeds to detect a small effect of learning from search.

## Laptop
Heavy jobs only one project at a time, at most 2 cores, with a temperature guard (freeze at 82 °C). Turbo is off and the CPU
capped at 80 % (originals: PERFBOOSTMODE 2, PROCTHROTTLEMAX 100). The session "Offene Projekte und To-dos" lowers the cap to 30 % when all
sessions are done.
