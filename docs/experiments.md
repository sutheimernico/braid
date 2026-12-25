# Experiments (pre-registered)

Written on 2026-12-25 before any full-size run. Deviations are appended at the end, never edited
in. No run is repeated to move a number.

**Model:** 1.29 M parameters unless noted. **Compute unit:** one token through the model; a trained
token counts three times. All arms get the same compute budget.

**Main metric:** solved@32 on the 100-task benchmark: the first of 32 samples that fits the 4 shown
examples must also be right on 16 hidden ones. **Second:** pass@1 (greedy).

| Arm | Curriculum |
|---|---|
| `selfplay` | the model invents tasks and learns from its own attempts |
| `random` | uniformly random programs, same number per iteration, same gate, no hindsight |
| `flood` | uniformly random programs, 80 times as many per iteration (interpreter time is free) |
| `nogate` | self-play, but trivial and duplicate behaviours are allowed into training |

**Seeds:** 3 per arm if time allows; the actual count is reported.

**H1** Self-play rises from near 0 to well above blind sampling on solved@32.
**H2** `selfplay` beats `random` at equal compute.
**H3** `selfplay` beats `flood`. This is the hard one: `flood` is the ordinary synthetic-data recipe.
**H4** Without the gate, self-play ends lower.
**H5** Learning at test time: on benchmark tasks the final model fails, continuing to train on its own
failed attempts (relabelled, using only the 4 shown examples) solves more tasks than drawing the
same number of samples from the frozen model.

**Reference points:** blind random programs and shortest-first brute force on the same tasks.

A difference counts as shown only if the seeds do not overlap; otherwise it is reported as open.

## Deviations
- 2026-12-25 00:12, before any full-size run: benchmark examples are drawn so that the task is
  well-posed (`scripts/freeze_bench.py`) and frozen in `src/braid/bench.json`. Two yes/no tasks stay
  ambiguous under four examples ("is the sum even", "are all numbers distinct") and are kept.
- 2026-12-25 00:29, before any full-size run: small probes with a tiny model (three of 3 minutes, two of
  13 minutes) showed that
  self-play floods itself with long programs while it cannot yet solve short ones. Added to the gate,
  for every gated arm alike: a length limit that starts at 2 words and rises by one when the measured
  solve rate at the limit reaches a threshold. `nogate` has no limit.
- Same time: hyperparameters are tuned only on 150 random held-out behaviours (`Bench.dev()`), which
  are banned from training as well. The benchmark plays no part in tuning.
- Before any full-size run: "well above blind sampling" in H1 is made precise. H1 counts as shown only
  if every self-play seed with 32 attempts beats blind guessing with 2,048 attempts (14 %).
- 2026-12-25 04:45, before any full-size run: a first pilot (6 variants, 18 minutes, dev set only, all
  scores at or near 0) exposed a flaw in the length limit. With free lengths the untrained inventor
  mostly wrote programs far above the limit, then learned to write only short ones, so a higher limit
  would hardly have been used. Now the curriculum sets the length and the proposer only chooses the
  words: lengths are uniform from 1 to the current limit, for every gated arm, random proposals
  included. `nogate` keeps free lengths.
- 2026-12-25 05:08, **final settings, fixed before the main runs.** Second pilot (6 variants, 10 minutes
  each, dev set only): `batch` 128 was the only self-play setting to unlock length 3 (690 known
  behaviours after 4.7 M units, against about 40 for the other four). Differences between learning
  rates were small. Dev scores (at most 2.7 % solved@8) are too low to rank settings, so the choice
  rests on progress of the curriculum.
  - Model: `dim` 96, 3 layers, `ff` 256 instead of `dim` 128, 4 layers. Reason: in the first pilot it
    got through about twice the compute units in the same time. The planned 1.29 M parameter model was
    dropped earlier for the same reason.
  - `batch` = `invent_batch` = 128, `muon_lr` 0.02, `lr` 0.003, `ready` 0.15. The rest are the defaults
    in `loop.Hyper`.
  - Budget: 60 M units per run, for every arm.
  - Seeds: two for `selfplay` and `flood`, one for `random` and `nogate`. The machine is shared and
    allows six processes. With one seed, H2 and H4 can only be reported as indications, not as shown.
