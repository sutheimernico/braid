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
- 2026-12-25 05:25, about 17 minutes into the main runs, at 4.7 to 5.2 M units: budget cut from 60 M to
  40 M units for all six runs. Reason: time only. At the measured speed they would have finished after
  the deadline. The author had looked at no
  benchmark score of these runs after the untrained checkpoint; an independent reviewer had opened the
  logs but reported no scores. The runs continued from their saved states; the remaining checkpoints follow the 40 M schedule.
- 2026-12-25 05:30, during the main runs, after an independent review of code and claims. Nothing about
  the runs was changed. Known limits of the design, written down before the results:
  - `selfplay` differs from `random` and `flood` in the proposer and in learning from failed attempts.
    `nogate` lacks the length limit, the duplicate check and the triviality check at once. H2, H3 and
    H4 compare these bundles, not single parts.
  - With two runs against two, complete separation happens by chance in one of three cases. A result
    is worded as "speaks for" or "speaks against", not as confirmed or refuted.
  - H5 uses two sampling seeds on one trained model.
  - The ban on benchmark behaviours means equal output on all 48 probes. A few nearly equal programs can
    pass and still score as right on the 20 benchmark examples. The export counts the affected tasks and
    reports the score without them.
  - The length limit rises by the solve rate on attempted tasks. `flood` attempts more brand-new tasks,
    so it may unlock lengths later at equal ability.
  - `nogate` stores duplicates and can fill its memory (300,000); checked after the runs.
  - Added reference point: guessing programs of at most two words solves 5 % with 32 attempts and 18 %
    with 2,048. The bar for H1 stays at the 14 % set beforehand; both are reported.
  - Three tasks, not two, are known to be ambiguous (also "count numbers above the average").
- 2026-12-25 05:49, at 8.1 to 8.9 M units: budget cut a second and last time, from 40 M to 30 M units for
  all six runs, again for time only. The machine gave the runs less than half the expected speed. The
  author had seen training logs (length limit, solve rate on own tasks) but no benchmark score.
- 2026-12-25: the laptop was put to sleep from 06:06 to 11:33. The runs were stopped at 11:34, at 14.4 to
  15.6 M units, and continued from their saved states with the settings and the 30 M budget unchanged,
  at lower CPU load. The benchmark curves up to 14 M units were looked at during this stop. Wall-clock
  times in the logs are therefore not comparable with an undisturbed run.
- 2026-12-25 12:25: the runs were stopped once more, for lack of memory, at 27 to 29 M units and
  continued from their saved states. In `nogate` the memory filled up (300,000) at 26.1 M units; from
  then on it trained on a fixed store.

## Results (2026-12-25)

Budget 30 M units per run, 360,288 parameters. Last checkpoint, benchmark of 100 tasks.

| Run | solved@32 | pass@1 | Length limit at the end | Known behaviours |
|---|---|---|---|---|
| `selfplay` 0 | 6 % | 0 % | 3 | 1,186 |
| `selfplay` 1 | 7 % | 1 % | 3 | 1,125 |
| `flood` 0 | 8 % | 0 % | 3 | 1,252 |
| `flood` 1 | 2 % | 0 % | 4 | 1,720 |
| `random` 0 | 6 % | 0 % | 5 | 862 |
| `nogate` 0 | 2 % | 0 % | none | 300,000 stored, duplicates included |

- **H1 not reached.** 6 and 7 % against a bar of 14 %. Better than blind guessing with the same 32
  attempts (1.2 %), about level with guessing programs of one or two words (5 %).
- **H2 open.** One `random` run, 6 %.
- **H3 open.** 6 to 7 % against 2 to 8 %: the runs overlap.
- **H4 open.** 2 % without gate and limit, but only one run.
- Scores move by several points from one checkpoint to the next (`selfplay` 1 went 10, 8, 5, 3, 7), so
  single values mean little.
- Nearly equal programs reached training for 5 tasks in `selfplay` and `flood` and 3 in `random`. Without
  them the scores are 5/95, 6/95, 6/95, 2/95, 6/97 and 2/100.

**What went wrong, looked at afterwards.** The model does use the examples: with its own examples
`selfplay` 0 loses 1.1 nats per token on known programs, with those of another task 3.4. But it stayed
at three words, because its solve rate there reached 13 % and the limit asks for 15 %. So it spent most
of its budget on the same 1,200 or so tasks, while 56 of the 100 benchmark tasks were written with four
words or more. Not tested: whether a softer limit, more compute or both would change the outcome.
- **H5 not answered.** The test-time learning run was stopped unfinished after 25 minutes, before any
  result was written or seen, to free the machine for the second version.

# Second version (pre-registered 2026-12-25, 13:26, before its main runs)

**Change of method.** The first version wrote a whole program blind. Now the policy sees the state the
interpreter has reached (top four stack values of each of the four examples, plus the wanted result) and rates the next
word. A best-first search over reached states uses these ratings. The policy learns from what the
search finds: shorter programs for known tasks, and detours, which are the answers to other questions.

**Arms.** `braid` is the full loop. `nosearch` is the control: the same network, search at test time and compute, but
it learns only from uniformly random programs, the usual synthetic-data recipe.

**Protection.** Stricter than before (`climb.Shield`): a program is dropped if it is right on all 20 examples of any
benchmark or tuning task, or if any rest of it from a single value onwards is right on such a task of three
words or more. The search and the network never see a benchmark task in training.

**Measure.** One answer per task: the first program found that fits the 4 shown examples, right only if it is also right on the 16
hidden ones. Work is counted in opened states; opening one runs all 41 words, and both the blind
and the guided search are charged the full 41. Main budget: 50 opened states (2,050 executed words).

**Blind reference** (breadth-first, no state visited twice), measured before the runs: 36 % with 50 opened states, 53 % with 500,
74 % with 5,000.

- **H6** Trained, with 50 opened states, every `braid` run solves more than blind search with ten times the work (more
  than 53).
- **H7** The same against a hundred times the work (more than 74).
- **H8** Every `braid` run ends above every `nosearch` run (50 opened states).

**Runs.** Two seeds per arm, 120 CPU minutes each on one core, 16 checkpoints, last checkpoint counts. CPU time is the budget
so that pauses and a throttled laptop change nothing. Search during checkpoints is not charged.

**Settings** were chosen on the 150 tuning tasks (`Bench.dev()`) in pilots of 1 to 6 minutes: one token per example instead of
one per value, 2 layers, batch 512. **Seen beforehand:** benchmark scores of one development run of 36 seconds
(28 to 31 %, below blind search). They led to one look at which lengths failed (3 words and more), and learning from detours was
added after that look. No benchmark score of any other run was seen.

## Follow-up on the search, written down before it ran (2026-12-25, 17:43)

Seen at this point: benchmark scores of all four finished runs at 10, 50 and 500 opened states, and the list of missed tasks. The lead
over blind search shrinks from 50 to 500 states. Suspected cause: the policy is too sure of itself, so one badly rated word
puts a good path out of reach.

**Change.** No new training. The ratings are mixed with a share of blind guessing: `p' = (1 - doubt) p + doubt / 41`.
**Choice.** `doubt` from 0, 0.05, 0.15, 0.3, 0.5, by the mean over all four runs and over 50 and 500 opened states on the 150
tuning tasks; the smaller value wins a tie. The chosen value is then scored on the benchmark once, at all budgets.
**Status.** Exploratory: it was prompted by benchmark results. H6 to H8 are judged with `doubt` 0, as registered.

## Second follow-up, written down before its benchmark run (2026-12-25, 17:50)

**Seen on the tuning tasks.** `doubt` does not help (largest mean at 0 to 0.05, so 0 stays). With 500 opened states `braid` 1 finds
a program that fits all four shown examples on 150 of 150 tasks, blind search on 130. The remaining misses are programs that fit by luck:
four examples do not settle the question.

**Measurement.** The same trained models and the same search, but eight shown examples. The network still sees four; the other
four only reject programs that fit those by luck, and the search goes on. Blind search gets the same eight. Right still means right on
all 20. Nothing to tune; all four runs and blind search are scored once at 50, 500 and 5,000 opened states.
**Status.** Exploratory, it does not replace H6 to H8.

## Results of the second version (2026-12-25)

375,088 parameters, last checkpoint, 100 benchmark tasks. Percent solved by number of opened states.

| Shown examples | Run | 10 | 50 | 500 | 5,000 |
|---|---|---|---|---|---|
| 4 (registered) | `braid` 0 | 37 | 52 | 61 | 66 |
| | `braid` 1 | 42 | 54 | 62 | 67 |
| | `nosearch` 0 | 40 | 53 | 61 | 67 |
| | `nosearch` 1 | 41 | 54 | 63 | 68 |
| | blind | not measured | 36 | 53 | 74 |
| 8 (exploratory) | `braid` 0 | | 56 | 71 | 82 |
| | `braid` 1 | | 59 | 72 | 82 |
| | `nosearch` 0 | | 57 | 69 | 81 |
| | `nosearch` 1 | | 56 | 71 | 82 |
| | blind | | 36 | 53 | 74 |

- **H6 missed, narrowly.** 52 and 54 against a bar of more than 53: one run of two is above it.
- **H7 missed.** 52 and 54 against more than 74.
- **H8 missed.** `braid` 52 and 54, `nosearch` 53 and 54. Learning from its own search brought nothing measurable on these tasks. The gain
  comes from training on random programs together with the guided search.
- **What holds.** All four trained runs beat blind search at the same number of opened states for 50 and 500. With four examples
  blind search is ahead at 5,000.
- **Why (exploratory).** A longer search finds more programs that fit four examples by luck. Blind search tries short programs first,
  and short programs are right more often. With eight examples the trained runs lead at all three budgets, and 500 opened states
  bring them to 69 to 72, close to what blind search needs 5,000 for (74).
- **Blind share (`doubt`).** Means on the tuning tasks: 0.7425 at 0, 0.7425 at 0.05, 0.7392 at 0.15, 0.7358 at 0.3, 0.7233 at 0.5. By the
  rule the value stays 0, so no extra benchmark run was made.
- An opened state is not a second: one look of the network costs more time than one blind state.

**Deviations and disclosures.**
- The runs shared 3 cores for the first minutes and 2 after that, and were frozen whenever the CPU reached 82 °C. The budget is CPU
  time, so this does not change it.
- Interim scores were looked at after 9 CPU minutes. Nothing in the running arms was changed after that.
- The first attempt at the final scoring was stopped because four processes at once ran out of memory. Search groups became smaller, and the
  5,000 budget is measured on the benchmark only, not on the tuning tasks.
- The two runs per arm are few. A small effect of learning from search cannot be excluded.

# Third version: asking back (pre-registered 2026-12-26, before any benchmark run)

**Why.** The remaining misses are mostly programs that fit four examples by luck. If the search goes on after the first fit and
collects all fitting programs, a right one is among them for 88 % of the tuning tasks (`braid` 0, 50 opened states), but the first
one is right for only 73 %. Choosing without new information did not help: shortest, likeliest, a mix of both, or a vote among
programs that behave alike all scored 71 to 73 % (`scripts/pick.py`). What is missing is information.

**Change.** No new training. Braid asks back (`src/braid/ask.py`): from 64 random inputs it picks the one on which its fitting programs
disagree most (entropy of the answers, weighted by the policy's path probability). The task giver supplies that one answer, programs
that disagree are dropped, the likeliest remaining one is the answer. It asks nothing when all candidates agree on all 64.
**Control.** The same candidates, but the question is drawn at random. Blind search may ask in the same way.

**Seen beforehand:** the tuning tasks only. `braid` 0 at 500 opened states after 0 to 4 chosen questions: 76, 90, 93, 95, 95 %; random
questions: 76, 83, 86, 89, 89 %. Blind search at 500 with chosen questions: 63, 77, 79, 80, 80 %.

One run per setting, 100 benchmark tasks, 50 and 500 opened states. Judged at 500 opened states:

- **H9** One chosen question solves more than one random question, in both `braid` runs.
- **H10** With one chosen question each, both `braid` runs solve more than blind search.
- **H11** One chosen question is worth more than four given examples: both `braid` runs solve more than 72, the best score with eight
  given examples at the same search budget.

A question is extra information from the task giver. Scores with questions are therefore never compared with scores without them as if
the conditions were equal.

**Disclosure.** The text above was written before the first benchmark run but committed after it: a style check stopped the commit and
the runs started anyway. At the time of the commit the results at 50 opened states and blind search at 500 were known, those of the
trained models at 500, on which H9 to H11 are judged, had not been looked at. No word above was changed.

## Results of asking back (2026-12-26)

Percent of 100 benchmark tasks after 0 to 4 questions, four shown examples. The hidden program gave the answers.

| Opened states | Run | Question | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|---|---|
| 500 | `braid` 0 | chosen | 62 | 70 | 71 | 71 | 71 |
| | | random | 62 | 65 | 67 | 68 | 70 |
| | `braid` 1 | chosen | 61 | 69 | 70 | 70 | 70 |
| | | random | 61 | 63 | 67 | 69 | 70 |
| | `nosearch` 0 | chosen | 62 | 68 | 68 | 69 | 69 |
| | | random | 62 | 63 | 65 | 66 | 67 |
| | `nosearch` 1 | chosen | 62 | 69 | 71 | 71 | 71 |
| | | random | 62 | 66 | 69 | 70 | 70 |
| | blind | chosen | 53 | 53 | 53 | 53 | 53 |
| | | random | 53 | 52 | 52 | 52 | 52 |
| 50 | `braid` 0 | chosen | 52 | 56 | 56 | 56 | 56 |
| | `braid` 1 | chosen | 54 | 58 | 59 | 59 | 59 |
| | blind | chosen | 36 | 36 | 36 | 36 | 36 |

- **H9 reached.** One chosen question: 70 and 69. One random question: 65 and 63.
- **H10 reached.** Blind search with one chosen question stays at 53. The gap to blind search was 61 and 62 against 53 without questions.
- **H11 missed.** 70 and 69 against a bar of more than 72. Four further given examples are worth slightly more than one chosen question.
- The gain on the tuning tasks was larger (76 to 90 for `braid` 0). Those tasks are random programs, for which more rival programs fit.
- After the second question hardly anything is gained: the right program is then usually not among the candidates.
- The control `nosearch` gains as much. Asking works because the guided search finds many fitting programs, not because of how the
  policy was trained.
- Without questions the likeliest fitting program is the answer here, elsewhere the first one found, so 0 questions can differ by a point.
- Two runs, one draw of the 64 possible questions, one draw of the random questions. The random line would move with another draw.
