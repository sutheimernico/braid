import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from braid.lang import MAX_IN_LEN, N_WORDS, WORDS, parse, run
from braid.vm import OUT_FAIL, OUT_INT, brute, run_batch


def c_run(prog, xs):
    row = np.zeros((1, 1, MAX_IN_LEN), np.int16)
    row[0, 0, : len(xs)] = xs
    p = np.zeros((1, max(1, len(prog))), np.int8)
    p[0, : len(prog)] = prog
    out, n = run_batch(p, [len(prog)], row, [[len(xs)]])
    n = int(n[0, 0])
    if n == OUT_FAIL:
        return None
    return int(out[0, 0, 0]) if n == OUT_INT else out[0, 0, :n].tolist()


@pytest.mark.parametrize(
    ("text", "xs", "want"),
    [
        ("dup 2 % 0 = keep", [1, 2, 3, 4], [2, 4]),
        ("sort rev 1 at", [3, 9, 4], 4),
        ("dup rev = min", [1, 2, 1], 1),
        ("2 /", [-3, 3], [-2, 1]),
        ("5 %", [-3, 7], [2, 2]),
        ("len iota", [7, 7, 7], [0, 1, 2]),
        ("0 /", [1, 2], None),
        ("dup", [1, 2], None),
        ("10 * 10 *", [1, 2], None),
        ("drop", [1, 2], None),
    ],
)
def test_known_programs(text, xs, want):
    assert run(parse(text), xs) == want
    assert c_run(parse(text), xs) == want


def test_c_matches_reference_on_many_random_programs():
    """Differential test; most random programs fail, so also require many valid ones."""
    rng = np.random.default_rng(0)
    valid, seen = 0, set()
    for _ in range(30_000):
        prog = rng.integers(0, N_WORDS, rng.integers(1, 7)).tolist()
        xs = rng.integers(-9, 10, rng.integers(2, 7)).tolist()
        want = run(prog, xs)
        assert c_run(prog, xs) == want, (prog, xs)
        if want is not None:
            valid += 1
            seen.update(prog)
    assert valid > 1000
    assert len(seen) == len(WORDS)


@settings(max_examples=150, deadline=None)
@given(
    st.lists(st.integers(0, N_WORDS - 1), max_size=10),
    st.lists(st.integers(-9, 9), min_size=2, max_size=6),
)
def test_c_matches_reference(prog, xs):
    assert c_run(prog, xs) == run(prog, xs)


def test_brute_finds_the_shortest_program():
    xs = [[3, 1, 2], [5, 9], [4, 4, 1, 0]]
    ref = parse("sort rev")
    inp, want = np.zeros((3, 6), np.int16), np.zeros((3, 8), np.int16)
    for i, x in enumerate(xs):
        inp[i, : len(x)] = x
        y = run(ref, x)
        want[i, : len(y)] = y
    lens = [len(x) for x in xs]
    prog, tried = brute(inp, lens, want, lens, 4, 10**6)
    assert len(prog) == 2 and all(run(prog, x) == run(ref, x) for x in xs)
    assert 0 < tried < 2000
    assert brute(inp, lens, want, lens, 4, 10)[0] is None
