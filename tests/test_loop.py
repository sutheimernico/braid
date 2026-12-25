import json

import numpy as np
import pytest
import torch

from braid import bench
from braid.evaluate import Bench
from braid.gate import Gate, pack
from braid.lang import parse
from braid.loop import ARMS, Hyper, Loop, Memory, frontier, train
from braid.model import Config

CFG = Config(dim=32, layers=1, heads=2, ff=64)
H = Hyper(propose=128, tasks=8, attempts=4, batch=16, invent_batch=16, steps=1)


def check(*texts):
    return Gate().check(*pack([parse(t) for t in texts]))


def test_benchmark_has_100_distinct_tasks():
    assert len(bench.TASKS) == 100
    assert len({n for n, _ in bench.TASKS}) == 100
    g = Gate()
    assert len(g.dev) == 150 and len(g.banned) == 250


def test_gate_blocks_every_benchmark_behaviour_even_when_rewritten():
    fps, stats = Gate().check(*pack(bench.programs()))
    assert fps == [None] * 100 and stats["benchmark"] == 100
    fps, stats = check("rev sort", "0 + sum", "sort rev rev")  # sort, sum, sort
    assert fps == [None] * 3 and stats["benchmark"] == 3


def test_gate_blocks_trivial_and_failing_programs():
    fps, stats = check("rev rev", "drop 5", "5 at", "sort 2 *")
    assert fps[:3] == [None] * 3 and fps[3] is not None
    assert (stats["trivial"], stats["invalid"]) == (2, 1)


def test_length_limit_rises_only_when_the_solver_is_ready():
    loop = Loop(ARMS["flood"], 0, CFG, H)
    loop.step()
    assert loop.cap == 2 and loop.mem.plen[: loop.mem.n].max() <= 2
    loop.mem.by_len[2] = 0.9
    loop.step()
    assert loop.cap == 3
    assert Loop(ARMS["nogate"], 0, CFG, H).cap == 10


def test_same_behaviour_same_fingerprint():
    (a, b, c), _ = check("sort 2 *", "2 * sort", "2 * rev")
    assert a == b != c


def test_memory_keeps_the_shortest_program():
    m = Memory(10, dedupe=True)
    long, short = pack([parse("2 * sort 0 +"), parse("2 * sort")])[0]
    assert m.add(b"f", long, 5, 0) and not m.add(b"f", short, 3, 1)
    assert m.n == 1 and m.plen[0] == 3 and m.shortened == 1
    assert not m.add(b"f", long, 5, 2) and m.plen[0] == 3


def test_frontier_peaks_at_half():
    w = frontier(np.array([0.0, 0.5, 1.0], np.float32))
    assert w[1] == 1 and w[0] == w[2] < 0.05


def test_unattempted_tasks_are_judged_by_length():
    m = Memory(10, dedupe=False)
    for n in (2, 2, 9, 9):
        m.add(b"", np.zeros(10, np.int8), n, 0)
    for _ in range(60):
        m.measure(np.array([0, 2]), np.array([0.5, 0.0], np.float32))
    w = m.weight(np.arange(4))
    assert w[1] > 0.9 and w[3] < 0.1  # rows 1 and 3 were never attempted


def test_no_arm_ever_learns_a_benchmark_behaviour():
    gate = Gate()
    for name, arm in ARMS.items():
        loop = Loop(arm, 0, CFG, H)
        for _ in range(12):
            loop.step()
        mem = loop.mem
        assert mem.n > 0, name
        fps = gate.fingerprints(mem.progs[: mem.n], mem.plen[: mem.n])
        assert not gate.banned & set(fps), name


def test_runs_are_reproducible_and_evaluation_does_not_disturb_them():
    logs = []
    bench_ = Bench()
    for evaluate in (False, True):
        loop = Loop(ARMS["selfplay"], 3, CFG, H)
        rows = []
        for _ in range(4):
            rows.append(loop.step())
            if evaluate:
                bench_.score(loop.model, k=2)
        logs.append(rows)
    assert logs[0] == logs[1]


def test_bench_judges_reference_programs_as_correct():
    b = Bench()
    progs, plen = pack(bench.programs())
    fits, right = b.judge(np.arange(100), progs, plen)
    assert fits.all() and right.all()
    fits, right = b.judge(np.arange(100), np.roll(progs, 1, 0), np.roll(plen, 1))
    assert right.sum() <= 2
    assert torch.is_grad_enabled()


def test_an_interrupted_run_continues_exactly(tmp_path):
    def go(out, evaluate, **kw):
        return train("selfplay", ARMS["selfplay"], 5, 150_000, out, 4, CFG, H, evaluate, **kw)

    calls = []

    def crash(_model):
        calls.append(1)
        if len(calls) == 4:
            raise KeyboardInterrupt
        return {}

    whole = go(tmp_path / "a", lambda _m: {})
    with pytest.raises(KeyboardInterrupt):
        go(tmp_path / "b", crash, save_every=0)
    resumed = go(tmp_path / "b", lambda _m: {})
    assert resumed.it == whole.it and resumed.mem.n == whole.mem.n
    for a, b in zip(whole.model.parameters(), resumed.model.parameters(), strict=True):
        assert torch.equal(a, b)
    logs = [(tmp_path / d / "log.jsonl").read_text().splitlines() for d in "ab"]
    steps = [[x for x in map(json.loads, rows) if "eval" not in x] for rows in logs]
    assert steps[0] == steps[1] and len(logs[0]) == len(logs[1])
    assert not (tmp_path / "b" / "state.pt").exists()
