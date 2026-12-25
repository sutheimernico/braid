"""ctypes binding for vm.c, compiled on first use into build/."""

from __future__ import annotations

import ctypes
import hashlib
import os
import subprocess
from pathlib import Path

import numpy as np

from .lang import MAX_IN_LEN, MAX_LIST, MAX_OUT_LEN, WORDS

OUT_INT, OUT_FAIL = -1, -2
_SRC = Path(__file__).with_name("vm.c")
_BUILD = Path(__file__).resolve().parents[2] / "build"


def _load() -> ctypes.CDLL:
    tag = hashlib.sha256(_SRC.read_bytes()).hexdigest()[:12]
    lib = _BUILD / f"vm-{tag}.so"
    if not lib.exists():
        _BUILD.mkdir(exist_ok=True)
        tmp = lib.with_suffix(f".{os.getpid()}.tmp")  # parallel runs may compile at once
        subprocess.run(
            ["gcc", "-O3", "-march=native", "-shared", "-fPIC", "-o", str(tmp), str(_SRC)],
            check=True,
        )
        tmp.replace(lib)
    return ctypes.CDLL(str(lib))


_lib = _load()
_lib.brute.restype = ctypes.c_int
assert len(WORDS) == 41 and MAX_LIST == 16  # vm.c hardcodes both


def _p(a: np.ndarray):
    return a.ctypes.data_as(ctypes.c_void_p)


def run_batch(progs, plen, inputs, in_len):
    """Run n programs on k inputs each.

    progs [n, w], plen [n]; inputs [k, 6] shared by all programs, or [n, k, 6].
    Returns (out [n, k, 8] zero-padded, out_len [n, k]); out_len is -1 for an int, -2 for a failure.
    """
    progs = np.ascontiguousarray(progs, np.int8)
    plen = np.ascontiguousarray(plen, np.int8)
    inputs = np.ascontiguousarray(inputs, np.int16)
    in_len = np.ascontiguousarray(in_len, np.int8)
    shared = inputs.ndim == 2
    n, k = len(progs), inputs.shape[-2]
    assert inputs.shape[-1] == MAX_IN_LEN and (shared or len(inputs) == n)
    out = np.zeros((n, k, MAX_OUT_LEN), np.int16)
    out_len = np.zeros((n, k), np.int8)
    if n:
        _lib.run_batch(n, progs.shape[1], _p(progs), _p(plen), k, int(shared),
                       _p(inputs), _p(in_len), _p(out), _p(out_len))  # fmt: skip
    return out, out_len


def brute(inputs, in_len, want, want_len, max_depth: int, budget: int):
    """Shortest-first exhaustive search. Returns (program or None, programs tried)."""
    inputs = np.ascontiguousarray(inputs, np.int16)
    in_len = np.ascontiguousarray(in_len, np.int8)
    want = np.ascontiguousarray(want, np.int16)
    want_len = np.ascontiguousarray(want_len, np.int8)
    prog, tried = np.zeros(16, np.int8), ctypes.c_int64()
    n = _lib.brute(len(inputs), _p(inputs), _p(in_len), _p(want), _p(want_len), max_depth,
                   ctypes.c_int64(budget), _p(prog), ctypes.byref(tried))  # fmt: skip
    return (prog[:n].tolist() if n else None), tried.value
