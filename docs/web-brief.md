# Brief: the braid web page

Read first: `docs/superpowers/specs/2026-12-25-braid-design.md`, `docs/experiments.md`,
`src/braid/{lang,tokens,model,loop,dream,export}.py`, `scripts/export_web.py`.

## Goal
One static page that makes a visitor say "wait, it taught itself that, from nothing?" within ten
seconds, and lets a machine-learning engineer check every claim. The model really runs in the
browser. Audience: people reviewing a job application, on a laptop or a phone.

## Stack
Vite 8, React 19, TypeScript 6 strict, vitest, eslint: copy versions and config from
`~/private/tollgate/web/package.json`. No UI or chart library, no backend. `base: "./"` (GitHub
Pages later). Dev and preview port **5211**, host 127.0.0.1. Fonts self-hosted (npm `@fontsource*`).
Scripts: dev, build, preview, typecheck, test, lint, gate (typecheck + test + lint).

## Part 1: engine (`web/src/engine/`, pure TypeScript, tested first)
- `lang.ts`: the interpreter including a step trace (stack after every word), same limits.
- `model.ts`: load manifest + .bin, dequantize, KV-cached decode, sampling with a seeded RNG,
  returning the probabilities over the 42 outputs at each step for the visualisation.
- Must match `fixtures.json` (written by export_web.py): all interpreter cases, token ids, logits to
  1e-2 absolute, greedy programs exactly.
- Runs in a Web Worker. Verify attempts against the shown examples only; `solved` means it fits them.

## Part 2: the page
Content, in this order. The first screen must already show the thing working, not describe it.
1. **The age slider** (hero). One task, the examples visible, and a slider over the checkpoints from
   birth to final. Moving it loads that checkpoint and the model answers live: words appear one by
   one, up to 32 attempts, wrong ones visible and struck, a hit is celebrated. At age 0 it babbles.
   Tasks can be picked from the 100, or the visitor types their own examples (validate limits).
   A solved program can be stepped through on its stack, one word at a time.
2. **How it learns**: invent, check, solve, relabel mistakes, learn. Show it with real programs from
   `ages[].inventions`, including what the gate throws out.
3. **Did it work**: curves of all arms and seeds over compute, with blind sampling and brute force as
   references; the 100 tasks as a grid that fills up while the age slider moves. State honestly what
   did not work. The text about results must be derived from the numbers in run.json at render time
   (which arm is ahead, by how much, whether seeds overlap), never hardcoded.
4. **Learning at test time**: recorded traces from `dreams` (label them as recorded): attempts getting
   closer round by round, against the frozen control. Hide the section when `dreams` is null.
5. Short method notes, limits, paper links, code link placeholder.
Show `note` from run.json as a visible banner when it is not empty.

## Design
Own visual world, taken from the name: Baron Münchhausen pulling himself out of the swamp by his own
braid. The braid is the main graphic and carries data: its strands are inventing, solving and
checking, and it grows with the model's age. Draw it as real SVG or canvas geometry with proper
over/under crossings and hair strands, not as an icon. Suggested palette: cold bog petrol, flaxen
yellow, one coral accent, pale blue-grey paper; change it if you find something better, but avoid:
dark cards with neon, cream paper with serif, purple gradients, emoji, eyebrow labels above every
heading, three-column feature cards, everything centred.
- One clear action per view. Every number has a small ⓘ with one plain sentence.
- Motion explains cause and effect: 150 to 250 ms, no entrance delays over 300 ms, respects
  prefers-reduced-motion.
- German by default with an EN toggle; both in one strings file. German copy is short and spoken, as
  you would explain it to your father: no slogans, no filler. Real umlauts.
- Works at 390, 768 and 1440 px, keyboard usable, contrast AA, focus visible.
- Every state exists: loading weights, load error, no solution in 32 attempts, invalid input.

## Rules
- Work only in `web/`. Never touch `src/`, `scripts/`, `runs/`, other projects, or git branches.
  Commit on `feat/v1` with explicit paths (never `git add -A`), Conventional Commits, English.
- The machine is shared and must stay quiet until 03:00: one light process at a time, vitest with
  `--maxWorkers=1`, no watchers left running. Stop your dev server when you are done.
- Development data: `runs/dev` (tiny model). Export it with
  `uv run python scripts/export_web.py runs/dev --note "ENTWICKLUNGSDATEN"`. The final data arrives
  later with the same shape but a larger model, more ages and more arms; do not tune copy to it.
- `web/public/data` and `fixtures.json` are generated; commit the fixtures, not the dev data.
- Look at your own screenshots at all three widths and in every state before reporting. Interaction
  tests assert effects (text or position changes), not that an element exists.
