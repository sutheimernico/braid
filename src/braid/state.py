"""ctypes binding for state.c: execution states, features and state expansion."""

from __future__ import annotations

import ctypes
import hashlib
import os
import subprocess
from pathlib import Path

import numpy as np

from .lang import MAX_IN_LEN, MAX_OUT_LEN, MAX_PROG, N_WORDS

K, TOK, VALS = (
    4,
    5,
    8,
)  # shown examples; tokens per example (4 stack slots + goal); numbers per token
_DIR = Path(__file__).parent
_BUILD = Path(__file__).resolve().parents[2] / "build"


def _load() -> ctypes.CDLL:
    src = _DIR / "state.c"
    tag = hashlib.sha256(src.read_bytes() + (_DIR / "vm.c").read_bytes()).hexdigest()[:12]
    lib = _BUILD / f"state-{tag}.so"
    if not lib.exists():
        _BUILD.mkdir(exist_ok=True)
        tmp = lib.with_suffix(f".{os.getpid()}.tmp")
        cmd = ["gcc", "-O3", "-march=native", "-shared", "-fPIC", "-o", str(tmp), str(src)]
        subprocess.run(cmd, check=True)
        tmp.replace(lib)
    return ctypes.CDLL(str(lib))


_lib = _load()
SIZE = _lib.state_size()


def _p(a: np.ndarray):
    return a.ctypes.data_as(ctypes.c_void_p)


def _c(a, dtype):
    return np.ascontiguousarray(a, dtype)


def random_programs(seed: int, x, xn, length):
    """Random programs whose words all run on the given inputs [n, 4, 6]. Returns (progs, ok)."""
    x, xn, length = _c(x, np.int16), _c(xn, np.int8), _c(length, np.int8)
    assert x.shape == (len(length), K, MAX_IN_LEN) and length.max() <= MAX_PROG
    prog, ok = np.zeros((len(x), MAX_PROG), np.int8), np.zeros(len(x), np.int8)
    _lib.random_programs(len(x), ctypes.c_uint64(seed), _p(x), _p(xn), _p(length), _p(prog), _p(ok))
    return prog, ok.astype(bool)


def trace(prog, length, x, xn):
    """One row per word of every program that runs: (kind, vals, word, words left)."""
    prog, length = _c(prog, np.int8), _c(length, np.int8)
    x, xn = _c(x, np.int16), _c(xn, np.int8)
    n, rows = len(prog), int(length.sum())
    assert prog.shape == (n, MAX_PROG) and x.shape == (n, K, MAX_IN_LEN)
    kind, vals = np.zeros((rows, K, TOK), np.uint8), np.zeros((rows, K, TOK, VALS), np.uint8)
    word, left = np.zeros(rows, np.int8), np.zeros(rows, np.int8)
    y, yn = np.zeros((n, K, MAX_OUT_LEN), np.int16), np.zeros((n, K), np.int8)
    m = _lib.trace(n, _p(prog), _p(length), _p(x), _p(xn), _p(kind), _p(vals), _p(word), _p(left),
                   _p(y), _p(yn))  # fmt: skip
    return kind[:m], vals[:m], word[:m], left[:m]


def start(x, xn) -> np.ndarray:
    x, xn = _c(x, np.int16), _c(xn, np.int8)
    out = np.zeros((len(x), SIZE), np.uint8)
    _lib.start(len(x), _p(x), _p(xn), _p(out))
    return out


def depth(states) -> np.ndarray:
    """Values on the stack; the count is the first int of a state."""
    return np.ascontiguousarray(states[:, :4]).view(np.int32)[:, 0]


def features(states, y, yn):
    n = len(states)
    states, y, yn = _c(states, np.uint8), _c(y, np.int16), _c(yn, np.int8)
    assert states.shape == (n, SIZE) and y.shape == (n, K, MAX_OUT_LEN)
    kind, vals = np.zeros((n, K, TOK), np.uint8), np.zeros((n, K, TOK, VALS), np.uint8)
    _lib.features(n, _p(states), _p(y), _p(yn), _p(kind), _p(vals))
    return kind, vals


def expand(states, y, yn):
    """All valid one-word continuations: (states, parent, word, hash, reaches the goal)."""
    n = len(states)
    states, y, yn = _c(states, np.uint8), _c(y, np.int16), _c(yn, np.int8)
    m = n * N_WORDS + 1
    out, parent = np.empty((m, SIZE), np.uint8), np.empty(m, np.int32)
    word, h, hit = np.empty(m, np.int8), np.empty(m, np.uint64), np.empty(m, np.int8)
    m = _lib.expand(n, _p(states), _p(y), _p(yn), _p(out), _p(parent), _p(word), _p(h), _p(hit))
    return out[:m], parent[:m], word[:m], h[:m], hit[:m].astype(bool)


def bfs(x, xn, y, yn, budget: int, max_len: int = MAX_PROG):
    """Blind breadth-first search without repeated states: (program or None, words executed)."""
    prog, runs = np.zeros(16, np.int8), ctypes.c_int64()
    x, xn, y, yn = _c(x, np.int16), _c(xn, np.int8), _c(y, np.int16), _c(yn, np.int8)
    n = _lib.bfs(_p(x), _p(xn), _p(y), _p(yn), ctypes.c_int64(budget), max_len, _p(prog),
                 ctypes.byref(runs))  # fmt: skip
    return (prog[:n].tolist() if n else None), runs.value
