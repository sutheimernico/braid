# Brief: the braid web page, second version

The first version of the experiment missed its goal: the model wrote whole programs blind and solved 6 to 7
of 100 tasks. The second version replaces the method. The page must follow. Read first:
`src/braid/{lang,state.c,state,policy,search,climb}`, `scripts/export_climb.py`, `docs/web-brief.md`
(stack, design rules, copy rules and working rules there still hold), then the whole of `web/src`.

## What is different now
- The model never writes blind. It looks at the *state* the interpreter has reached (what is on the stack for
  each of the 4 examples, plus the wanted result) and rates the 41 next words.
- A search uses it: it keeps a queue of reached states and always opens the most promising one
  (`search.py`). Opening a state runs all 41 words on it. The budget is 50 opened states = 2,050 executed words.
- It teaches itself: every search finds shorter programs for known tasks (`shortcuts` in run.json), and
  every detour that leaves one value is the answer to *another* question, so it becomes a new task with a
  known solution. No dataset, no pretrained weights.
- Reference: blind breadth-first search on the same states with 50, 500 and 5,000 opened states (`blind`).
  The untrained model searches blind too, so at birth both are equal. The question is how many times less
  work the trained model needs.

## Part 1: engine (`web/src/engine/`)
Replace the word-by-word decoder: `features` (as state.c), the `Policy` network (as policy.py, generic over the
config in the manifest), and the search with width 1 (as search.py: cost = summed negative log probability,
duplicate states dropped by a string key, ties broken by insertion order). `fixtures.json` has the
reference values: interpreter, features and logits per row (1e-2 absolute), and for 20 tasks the program and
number of opened states, which must match exactly. The worker streams each opened state: its program so far, the
stacks, the 41 probabilities, which children are new. Same worker and cancel rules as today. Add a blind mode
(uniform probabilities, no network).

## Part 2: the page
Keep the visual world (Münchhausen's braid, bog, sky), fonts, palette, DE/EN toggle and the age slider with the braid as the
score curve. Rebuild the content around the search:
1. **Hero:** the same task solved live at the chosen age, with the search *visible* as a growing tree (or a form
   you find clearer): opened states, dead ends, the path that wins. Next to it the count of opened states,
   against the blind search on the same task, running side by side as a race. The visitor must see within ten seconds that
   the newborn gropes around and the trained model walks almost straight to the answer. Tasks from the 100 or
   typed by the visitor. The found program can be stepped through on its stack.
2. **How it learns:** search, shortcut, detour becomes a new task, learn. Use real `shortcuts`
   (before → after), they are the most convincing part: animate one long program shrinking to the short one.
3. **Did it work:** solved tasks over training time for all runs of `braid` and the control `nosearch`
   (random programs only, the usual synthetic-data recipe), the three blind levels as horizontal references; a
   chart of solved tasks against work per task (log scale) from `arms[].budgets` {"50": {solved}, ...} and `blind`; the grid of 100
   tasks. Verdict sentences are derived from the numbers at render time and must also be right when the
   goal is missed, runs overlap, or `budgets` is empty.
4. **What came before:** two sentences and one small figure on the failed first version (6 and 7 of 100, see
   `docs/experiments.md`) and what changed because of it. That honesty is a selling point.
5. Method notes, limits, papers (AlphaZero/expert iteration 1712.01815 and 1705.08439, Levin tree search 1811.10928, hindsight
   experience replay 1707.01495, execution-guided synthesis; verify each number and title before citing).
Remove the dreams section and dead code of the first version in `web/`. Keep `Every state exists` from the first brief.

## Rules
- Work only in `web/`. Do not run training. Never touch other projects or git branches. Commit on `feat/v1`
  with explicit paths, checking `git branch --show-current` first.
- The laptop overheated last night: one light process at a time, `--maxWorkers=1`, no watchers left running. A dev server
  already runs on http://127.0.0.1:5211 with hot reload; use it, do not stop it, do not start another.
- `web/public/data` currently holds DEVELOPMENT DATA of a 36-second run (its scores are poor and mean nothing).
  The final data has the same shape with 16 ages and several runs. Do not tune copy to it. Do not commit it.
- Copy: German, spoken, short. No exclamation of success that the numbers do not back.
- Before reporting: `npm run gate` green, screenshots at 390, 768 and 1440 px of every state (loading, error, running,
  solved, not solved, own examples valid and invalid, both languages, reduced motion), looked at and fixed.
  Report: what you built, state table with verdicts, what is not checked.
