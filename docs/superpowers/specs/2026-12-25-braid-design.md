# braid: design

Status: approved scope "build it overnight" (Nico, 2026-12-24). Decisions below were taken by the
lead without a further approval round.

## Idea
A transformer with random weights teaches itself to write programs. It gets no dataset, no
pretrained weights and no human examples. One model plays two roles: it *invents* small programs
and it *solves* tasks (four input/output examples in, a program out). An interpreter runs every
program and is the only source of truth.

The name: inventing, solving and checking are three strands of one loop. The picture behind it is
Baron Münchhausen, who pulled himself out of a swamp by his own hair.

## Why this and not a tuned 7B model
The machine has no usable GPU. Fine-tuning a pretrained model overnight on a CPU would be a few
hundred steps and mostly show what the pretrained model already knew. From random weights every
bit of ability is visibly earned, and the whole experiment can be repeated with several seeds.

## Prior work this builds on
| Work | What is taken | What is different here |
|---|---|---|
| Self-Play Pretraining with Zero Data (2609.30063, Sep 2026) | tabula rasa, generator proposes programs, random-prior baseline | there the learner predicts output bytes; here it must *write* the program (induction) |
| Absolute Zero (2505.03335) | one model proposes and solves, executor verifies | starts from random weights instead of a pretrained LLM |
| Survive or Collapse (2605.22217, May 2026) | the data gate as the stability lever; ablated here | tested on program induction |
| Vocabulary Dropout (2604.03472, COLM 2026) | random word bans while inventing | same mechanism, tiny scale |
| CodeIt (2402.04858) | hindsight relabelling of failed programs | from scratch, and reused at test time |
| Muon | optimizer for hidden matrices | own float32 version, see `muon.py` |

## The loop
1. **Invent** 256 programs from the bare INVENT token, with word dropout.
2. **Gate**: a program becomes a task only if it runs on 48 probe inputs, depends on its input,
   changes it, is not already known, and does not act like any benchmark task.
3. **Solve**: 8 attempts each on 48 tasks; the interpreter checks 4 shown and 4 hidden examples.
4. **Hindsight**: failed attempts that run are correct answers to a different question and pass
   through the same gate into memory.
5. **Learn**: cross-entropy on memory with freshly drawn examples each time (solver role), plus
   reward-weighted cross-entropy for the inventor role, weight highest at a 50 % solve rate.

Memory keeps the shortest known program per behaviour, so targets improve over time.

This is expert iteration (search, verify, imitate), not GRPO: with a verifier this cheap and
programs this short, imitating verified successes uses every sampled token.

## Language
41 postfix words over ints and int lists (`lang.py`). Limits: 10 words, final values within ±99.

## Benchmark
100 named tasks (`bench.py`), frozen before the first real run. Their behaviours are banned from
training in every arm, including the primitives themselves ("sort", "sum" as whole programs).

## Demo
A static page. The trained checkpoints run in the browser: type examples, watch the same question
answered by the model at different ages.

## Outcome (2026-12-25)
The loop above is the first version. It solved 6 and 7 of 100 tasks and was replaced the same day: the network now rates the next
word from the states the interpreter has reached, and a best-first search uses the ratings (`climb.py`, `search.py`,
`state.py`). Inventing tasks with the model was dropped, because it brought nothing in pilots. Second version: 52 and 54 with 50 opened states, blind
search 36. All three registered goals were missed. Numbers and deviations: `docs/experiments.md`.
