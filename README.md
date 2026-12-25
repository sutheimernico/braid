# Braid

A small transformer that starts from random weights, invents its own programming tasks and learns
from its attempts to solve them. No training data, no pretrained model, no human examples: the only
teacher is an interpreter that runs programs. Everything trains on a laptop CPU.

## Result so far: it learns, but not enough

| Arm | Tasks solved with 32 attempts, of 100 |
|---|---|
| `selfplay` (2 runs) | 6 and 7 |
| `flood` (2 runs) | 8 and 2 |
| `random` (1 run) | 6 |
| `nogate` (1 run) | 2 |
| blind guessing, any length | 1.2 |
| blind guessing, one or two words | 5 |

The bar set before the runs was 14 %, and self-play missed it. The comparisons between the arms stay
open: the runs overlap, or there is only one. The likely cause is the length limit. The model does read
the examples, but it got stuck at three-word programs and kept practising the same 1,200 or so tasks.
Details, including every change made along the way: [docs/experiments.md](docs/experiments.md).

## How it works

One model plays two roles in a tiny language of 41 words that transforms lists of numbers.

1. **Invent.** The model writes programs from nothing.
2. **Gate.** The interpreter runs them on 48 fixed inputs. Programs that crash, do nothing
   interesting or repeat a known behaviour are dropped. A length limit starts at 2 words and rises
   only when the model solves enough tasks at the current length.
3. **Solve.** The model sees four input/output examples and writes programs that should fit them.
4. **Verify and relabel.** A wrong program is still the right answer to a different question, "what
   does *this* program do?", so new behaviours found by accident become tasks too.
5. **Learn.** The solver trains on the shortest known program per behaviour. The inventor trains
   most on tasks that are solved about half the time.

## What is compared

All arms get the same compute budget, counted in tokens through the model.

| Arm | Where tasks come from | Learns from failed attempts | Gate and length limit |
|---|---|---|---|
| `selfplay` | the model invents them | yes | yes |
| `random` | random programs, same number per iteration | no | yes |
| `flood` | random programs, 80 times as many (the ordinary synthetic-data recipe) | no | yes |
| `nogate` | the model invents them | yes | no, only crashes and test tasks are dropped |

So `selfplay` differs from `random` and `flood` in two ways at once, and the comparison cannot tell
which one matters.

The test is 100 named tasks. Every arm bans programs that give the same output as one of them on all 48
probe inputs. Nearly equal programs that differ only on rare inputs can still get in; the export counts
them and also scores the runs without the affected tasks. Hypotheses were written down before the main
runs, and later changes are logged: [docs/experiments.md](docs/experiments.md).

Two reference points on the same 100 tasks:

- Brute force, shortest program first, is right on 91, after trying up to 15 million programs. Search
  beats a small model here. The question is how much a model can learn without data, not whether it is
  the best way to solve these tasks.
- Blind guessing solves 1.2 % with 32 attempts and 14 % with 2,048. Guessing only programs of one or two
  words does better: 5 % and 18 %.

## Run it

Needs [uv](https://docs.astral.sh/uv/), gcc and Node.

```bash
uv sync
uv run pytest -q
OMP_NUM_THREADS=1 uv run python scripts/train.py selfplay --seed 0 --budget 5e6 --threads 1 --out runs/try

uv run python scripts/export_web.py runs/try
npm --prefix web install
npm --prefix web run dev
```

The page runs the trained checkpoints in the browser. Its TypeScript engine is tested against outputs
exported from PyTorch.

## Limits

- The language is tiny: programs have at most 10 words, lists hold small integers.
- This is a controlled experiment in self-improvement, not a general coding model.
- At least three of the 100 tasks stay ambiguous with four examples and are kept.

## Related work

- [Self-Play Pretraining with Zero Data](https://arxiv.org/abs/2609.30063), the closest relative
- [Absolute Zero](https://arxiv.org/abs/2505.03335), a model that proposes and solves its own tasks
- [CodeIt](https://arxiv.org/abs/2402.04858), relabelling failed programs
- [Vocabulary Dropout](https://arxiv.org/abs/2604.03472), used here to keep inventions varied
