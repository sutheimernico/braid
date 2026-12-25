#!/usr/bin/env bash
# The main runs of the second version. Safe to start again: every run resumes from its saved state.
cd "$(dirname "$0")/.." || exit 1
export OMP_NUM_THREADS=1
for run in "braid 0" "braid 1" "nosearch 0" "nosearch 1"; do
  read -r arm seed <<<"$run"
  .venv/bin/python scripts/climb.py "$arm" --seed "$seed" --minutes 120 \
    >>"runs/climb-$arm-s$seed.txt" 2>&1 &
done
wait
