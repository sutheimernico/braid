# 2026-12-26: public, and the model asks back

## Done
- Repository public, demo on GitHub Pages (`.github/workflows/pages.yml`, deploys every push to `main` after the web gate).
  Before publishing: gitleaks over all commits and the demo data (no leaks), commit addresses already noreply, internal notes removed.
- Asking back: `src/braid/ask.py`, `scripts/ask.py`, `web/src/engine/ask.ts`, section "Es fragt zurück" on the page. No new training.

## Result
One chosen question: 61 and 62 to 69 and 70 of 100 (500 opened states). Random question 63 and 65, blind search 53. H9 and H10
reached, H11 missed. Table and disclosure: `docs/experiments.md`.

## State review of the new section (real data)
| State | Verdict |
|---|---|
| Question, 390, 820, 1280, 1440, DE and EN | ok, no overflow |
| Answered to the end, right program | ok, says what it would have answered without asking |
| Own typed answer: invalid, matching nobody | ok, answer is listed, can be cleared |
| Own examples; examples no program fits | ok |
| Weights do not load | ok, retry button |
| Keyboard: focus after answering, typing and clearing | ok |

Chromium at all widths, Firefox at 1280. Independent review 3.5 of 5; its findings were fixed afterwards, no second review.

## Where to pick up
- Everything is on `main`. The page deploys itself; check the run under "Actions" on GitHub.
- Local page: `npm --prefix web run dev`, http://127.0.0.1:5211/
- Trained runs are in `runs/climb-{braid,nosearch}-s{0,1}/`, git-ignored: they exist only on one laptop. Without them the scoring
  and export scripts cannot be repeated, only retrained (four runs, two CPU hours each).
- `scripts/export_climb.py` leaves task 57 out of the question examples; the comment there says why, `web/src/data/ask.test.ts` checks
  the rest.

## Open
- Not tested: Safari (WebKit does not start on this machine), a real phone, screen readers.
- Portfolio entry.
- Idea: feed the answer back into the search, so it can find a program that was not among the candidates.
