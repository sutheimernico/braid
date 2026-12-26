# Braid

**Live demo: https://sutheimernico.github.io/braid/** (runs the trained model in your browser)

A small transformer that starts from random weights and learns to program from an interpreter alone. No
training data, no pretrained model, no human examples. Two CPU hours on one laptop core.

## Result

100 hidden test tasks, each given as a few input/output examples. The number is how many are solved, by how many
intermediate states the search may open per task.

| | 50 states | 500 states | 5,000 states |
|---|---|---|---|
| **Trained, 4 examples** (2 runs) | **52 and 54** | **61 and 62** | 66 and 67 |
| Blind search, 4 examples | 36 | 53 | **74** |
| **Trained, 8 examples** (2 runs, exploratory) | **56 and 59** | **71 and 72** | **82 and 82** |
| Blind search, 8 examples | 36 | 53 | 74 |

- **What works:** with 50 or 500 states the trained model solves clearly more than blind search.
- **Where it loses:** with four examples and 5,000 states blind search is ahead. The model then finds programs that fit
  the four examples by luck. With eight examples most of these are rejected.
- **What did not work:** all three goals set beforehand were missed, one of them narrowly (52 and 54, the goal was more
  than 53 in both runs). Learning from its own search was no better than learning from random programs (control
  runs: 53 and 54).

The first version wrote whole programs without looking at intermediate results and solved 6 and 7. That was measured
differently (32 written programs per task), so the two numbers are not directly comparable.

## It asks back

Four examples often fit several programs. Instead of guessing, Braid collects all fitting programs, finds the input on which they
disagree most and asks for that one answer. No extra training. 100 test tasks, 500 states:

| | no question | one question |
|---|---|---|
| **Trained, question chosen by the model** (2 runs) | 61 and 62 | **69 and 70** |
| Trained, question drawn at random | 61 and 62 | 63 and 65 |
| Blind search, question chosen the same way | 53 | 53 |

Two of the three goals set beforehand were reached. The third, one question beating four extra given examples (72), was missed.
After four questions random ones have almost caught up (70 and 70 against 70 and 71), and the control trained on random programs only
gains about as much (68 and 69 with one question). You can answer its questions yourself in the live demo.

Every hypothesis, change and failure is in [docs/experiments.md](docs/experiments.md).

## How it works

The language has 41 words and transforms lists of numbers: `sort`, `rev`, `uniq` and so on.

1. **Look.** After every word the interpreter shows the state it has reached, for four examples at once.
2. **Rate.** The network sees these states and the wanted results and rates the 41 possible next words.
3. **Search.** The most likely path is continued first. States seen before are dropped.
4. **Learn.** The network trains to predict the next word of programs that solve a task. Tasks come from random programs.
   In the full loop two more sources come from its own search:
   - **Shortcuts:** a shorter program for a task it already knew.
   - **Detours:** a dead end is still the right answer to a different question.

| Arm | Learns from |
|---|---|
| `braid` | random programs, shortcuts and detours |
| `nosearch` (control) | random programs only |

Programs that solve a test task are banned from training in both arms (`climb.Shield`), and so are longer programs that
contain the solution of a test task with three or more words at their end.

## Run it

The demo needs only Node (22 or newer); the trained checkpoints are in the repository:

```bash
npm --prefix web ci
npm --prefix web run dev                               # http://127.0.0.1:5211/
```

Tests and training need [uv](https://docs.astral.sh/uv/) and gcc:

```bash
uv sync
uv run pytest -q
```

To repeat the experiment from scratch. The training runs themselves (`runs/`) are not in the repository, so the scoring commands
need the first line to have finished:

```bash
scripts/climb_runs.sh                                  # four runs, two CPU hours each
uv run python scripts/climb_final.py runs/climb-*-s?   # scores at 10, 50, 500 and 5,000 states
uv run python scripts/blind.py                         # blind search, 4 examples
uv run python scripts/eight.py blind                   # and with 8 examples
uv run python scripts/eight.py runs/climb-braid-s0     # once per run

uv run python scripts/ask.py bench 500 blind          # asking back, blind and once per run
uv run python scripts/ask.py bench 500 runs/climb-braid-s0   # once per run

uv run python scripts/export_climb.py runs/climb-braid-s0 \
  --arms runs/climb-braid-s1 runs/climb-nosearch-s0 runs/climb-nosearch-s1
```

The last command overwrites `web/public/data/` with your own runs.

The page runs the trained checkpoints in the browser. Its TypeScript engine is tested against outputs exported from
PyTorch.

## Where things are

| Path | What |
|---|---|
| `src/braid/lang.py`, `vm.c` | the language and its fast interpreter |
| `src/braid/state.c`, `state.py` | reached states, their features, blind search |
| `src/braid/policy.py`, `search.py` | the network and the search it guides |
| `src/braid/climb.py` | training loop, and the shield that keeps test tasks out |
| `src/braid/ask.py` | asking back |
| `src/braid/bench.py`, `bench.json` | the 100 test tasks and their frozen examples |
| `web/src/engine/` | the same engine in TypeScript, checked against Python |
| `data/` | raw scores of blind search and of the tuning steps |
| `docs/experiments.md` | hypotheses, results, deviations |
| `loop.py`, `model.py`, `dream.py` in `src/braid/` | the first version, kept for the record |

Every push to `main` runs the web checks and deploys the demo.

## Limits

- The language is tiny: programs have at most 10 words, lists hold small integers.
- This is a controlled experiment, not a general coding model.
- Two runs per arm are few, so a small difference between the arms would go unnoticed.
- Work is counted in opened states, not seconds. A look of the network costs more time than a blind state.

## Related work

- [Self-Play Pretraining with Zero Data](https://arxiv.org/abs/2609.30063), the closest relative
- [Thinking Fast and Slow with Deep Learning and Tree Search](https://arxiv.org/abs/1705.08439): search as the teacher
- [Single-Agent Policy Tree Search With Guarantees](https://arxiv.org/abs/1811.10928): the search used here
- [Information-theoretic User Interaction](https://arxiv.org/abs/2006.12638): asking for the input that tells candidate programs
  apart; Braid's questions follow this older idea
- [Hindsight Experience Replay](https://arxiv.org/abs/1707.01495): a missed goal is another goal reached
- [Write, Execute, Assess](https://arxiv.org/abs/1906.04604): writing programs while looking at their state

## Licence

[MIT](LICENSE)
