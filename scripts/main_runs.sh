#!/usr/bin/env bash
# The pre-registered runs (docs/experiments.md). Start again after an interruption to continue.
set -u
cd "$(dirname "$0")/.."
CONFIG='{"dim": 96, "layers": 3, "heads": 4, "ff": 256}'
HYPER='{"batch": 128, "invent_batch": 128, "muon_lr": 0.02, "lr": 0.003, "ready": 0.15}'
for run in ${RUNS:-selfplay:0 selfplay:1 flood:0 flood:1 random:0 nogate:0}; do
  arm=${run%:*} seed=${run#*:}
  [ -f "runs/$arm-s$seed/memory.npz" ] && continue # already finished
  .venv/bin/python scripts/train.py "$arm" --seed "$seed" --budget 30e6 --threads 1 \
    --config "$CONFIG" --hyper "$HYPER" 2>"runs/$arm-s$seed.err" &
done
wait
