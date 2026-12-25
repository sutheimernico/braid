"""The second version: execution states, search and the shield around the benchmark."""

import numpy as np
import torch

from braid import bench
from braid import state as S
from braid.climb import ARMS, Climb, Hyper, Shield
from braid.evaluate import Bench
from braid.gate import pack, random_inputs
from braid.lang import MAX_PROG, WORDS, parse, run
from braid.policy import Policy, PolicyConfig
from braid.search import score, solve_many
from braid.vm import run_batch

TINY = PolicyConfig(dim=32, layers=1, heads=2, ff=32, val=8)


def some(n, longest=6, seed=0):
    rng = np.random.default_rng(seed)
    x, xn = random_inputs(rng, (n, S.K))
    plen = rng.integers(1, longest + 1, n).astype(np.int8)
    progs, ok = S.random_programs(seed, x, xn, plen)
    return progs[ok], plen[ok], x[ok], xn[ok]


def target(progs, plen, x, xn):
    y, yn = np.zeros((len(x), S.K, 8), np.int16), np.zeros((len(x), S.K), np.int8)
    for i in range(len(x)):
        for e in range(S.K):
            r = run(progs[i, : plen[i]], x[i, e, : xn[i, e]].tolist())
            v = [r] if isinstance(r, int) else r
            yn[i, e] = -1 if isinstance(r, int) else len(v)
            y[i, e, : len(v)] = v
    return y, yn


def test_random_programs_run_in_the_reference_interpreter():
    progs, plen, x, xn = some(300)
    assert len(progs) > 150
    for p, n, a, an in zip(progs, plen, x, xn, strict=True):
        for e in range(S.K):
            assert run(p[:n], a[e, : an[e]].tolist()) is not None


def test_trace_shows_the_state_before_each_word():
    x = np.tile(np.array([3, 1, 2, 0, 0, 0], np.int16), (1, S.K, 1))
    xn = np.full((1, S.K), 3, np.int8)
    progs, plen = pack([parse("sort dup sum")])
    # leaves two values, so it is no program and must be skipped
    assert len(S.trace(progs, plen, x, xn)[2]) == 0
    progs, plen = pack([parse("sort 2 take")])
    kind, vals, word, left = S.trace(progs, plen, x, xn)
    assert [WORDS[w] for w in word] == ["sort", "2", "take"] and left.tolist() == [3, 2, 1]
    assert kind[2, 0].tolist() == [1, 5, 0, 0, 4]  # number, list of 3, empty, empty, goal: 2
    assert (vals[2, 0, 1, :3] - 100).tolist() == [1, 2, 3]
    assert (vals[0, 0, 4, :2] - 100).tolist() == [1, 2]


def test_search_results_really_fit_and_batching_changes_nothing():
    progs, plen, x, xn = some(24, longest=3)
    y, yn = target(progs, plen, x, xn)
    torch.manual_seed(0)
    model = Policy(TINY).eval()
    many = solve_many(model, x, xn, y, yn, opened=40)
    assert sum(f.prog is not None for f in many) > 5
    for i, f in enumerate(many):
        one = solve_many(model, x[i : i + 1], xn[i : i + 1], y[i : i + 1], yn[i : i + 1], opened=40)
        assert one[0].prog == f.prog and one[0].opened == f.opened <= 40
        if f.prog:
            p, n = pack([f.prog])
            got = target(p, n, x[i : i + 1], xn[i : i + 1])
            assert (got[0][0] == y[i]).all() and (got[1][0] == yn[i]).all()


def test_shield_blocks_every_protected_task_also_as_the_rest_of_a_longer_program():
    shield = Shield()
    progs, plen = pack(bench.programs() + shield.gate.dev)
    assert not any(shield.check(progs, plen))
    hard = [p for p in bench.programs() if 3 <= len(p) < MAX_PROG]
    assert len(hard) > 50
    assert not any(shield.check(*pack([parse("rev") + p for p in hard])))
    assert shield.check(*pack([parse("rev dup scanhi + 4 +")]))[0] is not None


def test_blind_breadth_first_search_finds_the_shortest():
    b = Bench()
    i = b.names.index("second largest")
    prog, runs = S.bfs(b.x[i, :4], b.xn[i, :4], b.y[i, :4], b.yn[i, :4], 300_000)
    assert prog is not None and len(prog) <= 4 and runs <= 300_000


def test_climb_learns_and_keeps_only_programs_that_pass_the_shield():
    h = Hyper(propose=256, tasks=8, opened=16, steps=2, batch=64)
    c = Climb(ARMS["braid"], 0, TINY, h)
    first = c.step()
    logs = [c.step() for _ in range(8)]
    assert logs[-1]["loss"] < first["loss"]
    assert sum(r.get("detours", 0) for r in logs) > 0
    n = c.mem.n
    assert not c.shield.right_on(c.mem.progs[:n], c.mem.plen[:n]).any()  # nothing from the exam
    assert n > 100 and all(c.shield.check(c.mem.progs[:n], c.mem.plen[:n]))


def test_a_saved_run_continues_exactly(tmp_path):
    c = Climb(ARMS["braid"], 0, TINY, Hyper(propose=256, tasks=8, opened=16, steps=2, batch=64))
    for _ in range(3):
        c.step()
    torch.save(c, tmp_path / "state.pt")
    twin = torch.load(tmp_path / "state.pt", weights_only=False)
    a, b = [c.step() for _ in range(3)], [twin.step() for _ in range(3)]
    assert a == b
    pairs = zip(c.model.parameters(), twin.model.parameters(), strict=True)
    assert all(torch.equal(p, q) for p, q in pairs)


def test_more_examples_reject_lucky_programs_and_leave_the_rest_alone():
    b = Bench.dev()
    four, eight = (score(None, b, 50, shown=n)["rows"] for n in (4, 8))
    lucky = [i for i, r in enumerate(four) if r["fits"] and not r["right"]]
    assert sum(eight[i]["right"] for i in lucky) > 0
    for i, (p, q) in enumerate(zip(four, eight, strict=True)):
        if p["right"]:
            assert p == q
        if q["fits"]:
            prog, n = pack([q["prog"]])
            out, m = run_batch(prog, n, b.x[i, :8], b.xn[i, :8])
            assert (m[0] == b.yn[i, :8]).all() and (out[0] == b.y[i, :8]).all()
