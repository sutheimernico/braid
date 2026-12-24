"""The braid language: a tiny postfix stack language over ints and int lists.

A program is a sequence of words. The input list starts on the stack; a program is valid
on an input when no word fails and exactly one value is left. Everything the model ever
learns from is produced by executing programs in this language.

`run` is the readable reference. `vm.py` binds the C version used in training; the two are
checked against each other in tests/test_vm.py.
"""

from __future__ import annotations

NUMBERS = ["0", "1", "2", "3", "4", "5", "10"]
WORDS = [
    *NUMBERS,
    "dup", "swap", "over", "drop",
    "+", "-", "*", "/", "%", "lo", "hi",
    "<", ">", "=",
    "keep", "rev", "sort", "uniq", "take", "skip", "join",
    "sum", "prod", "max", "min", "len", "head", "last",
    "scan+", "scanhi", "delta", "iota", "box", "at",
]  # fmt: skip
WORD_ID = {w: i for i, w in enumerate(WORDS)}
N_WORDS = len(WORDS)

MAX_PROG = 10  # words per program
MAX_STACK = 6
MAX_LIST = 16  # intermediate list length
MAX_MID = 9999  # intermediate magnitude
MAX_OUT = 99  # final magnitude
MAX_OUT_LEN = 8  # final list length
MIN_IN_LEN, MAX_IN_LEN = 2, 6

Value = int | list[int]


class Invalid(Exception):
    """The program fails on this input."""


def parse(text: str) -> list[int]:
    return [WORD_ID[w] for w in text.split()]


def show(prog) -> str:
    return " ".join(WORDS[i] for i in prog)


def _scalar(op: str, a: int, b: int) -> int:
    match op:
        case "+":
            return a + b
        case "-":
            return a - b
        case "*":
            return a * b
        case "/" | "%":
            if b == 0:
                raise Invalid
            return a // b if op == "/" else a % b
        case "lo":
            return min(a, b)
        case "hi":
            return max(a, b)
        case "<":
            return int(a < b)
        case ">":
            return int(a > b)
        case _:
            return int(a == b)


def _broadcast(op: str, a: Value, b: Value) -> Value:
    if isinstance(a, int) and isinstance(b, int):
        return _scalar(op, a, b)
    if isinstance(a, int):
        return [_scalar(op, a, y) for y in b]
    if isinstance(b, int):
        return [_scalar(op, x, b) for x in a]
    if len(a) != len(b):
        raise Invalid
    return [_scalar(op, x, y) for x, y in zip(a, b, strict=True)]


def _need(cond: bool) -> None:
    if not cond:
        raise Invalid


def _unary(op: str, a: Value) -> Value:
    if op in ("iota", "box"):
        _need(isinstance(a, int))
        if op == "box":
            return [a]
        _need(0 <= a <= MAX_LIST)
        return list(range(a))
    _need(isinstance(a, list))
    match op:
        case "rev":
            return a[::-1]
        case "sort":
            return sorted(a)
        case "uniq":
            return list(dict.fromkeys(a))
        case "sum":
            return sum(a)
        case "len":
            return len(a)
        case "prod":
            p = 1
            for x in a:
                p *= x
                _need(abs(p) <= MAX_MID)
            return p
        case "scan+":
            return [sum(a[: i + 1]) for i in range(len(a))]
        case "scanhi":
            return [max(a[: i + 1]) for i in range(len(a))]
        case "delta":
            return [y - x for x, y in zip(a, a[1:], strict=False)]
    _need(len(a) > 0)
    return {"max": max, "min": min, "head": lambda v: v[0], "last": lambda v: v[-1]}[op](a)


def _check(v: Value) -> Value:
    if isinstance(v, int):
        _need(abs(v) <= MAX_MID)
    else:
        _need(len(v) <= MAX_LIST and all(abs(x) <= MAX_MID for x in v))
    return v


def step(stack: list[Value], word: str) -> list[Value]:
    """One word applied to a stack; returns the new stack (used for traces in the UI)."""
    s = list(stack)

    def pop() -> Value:
        _need(bool(s))
        return s.pop()

    if word.isdigit():
        s.append(int(word))
    elif word == "dup":
        a = pop()
        s += [a, a]
    elif word == "swap":
        b, a = pop(), pop()
        s += [b, a]
    elif word == "over":
        b, a = pop(), pop()
        s += [a, b, a]
    elif word == "drop":
        pop()
    elif word in ("+", "-", "*", "/", "%", "lo", "hi", "<", ">", "="):
        b, a = pop(), pop()
        s.append(_check(_broadcast(word, a, b)))
    elif word == "keep":
        m, a = pop(), pop()
        _need(isinstance(m, list) and isinstance(a, list) and len(m) == len(a))
        s.append([x for x, k in zip(a, m, strict=True) if k])
    elif word in ("take", "skip", "at"):
        n, a = pop(), pop()
        _need(isinstance(n, int) and isinstance(a, list) and n >= 0)
        if word == "at":
            _need(n < len(a))
            s.append(a[n])
        else:
            s.append(a[:n] if word == "take" else a[n:])
    elif word == "join":
        b, a = pop(), pop()
        _need(isinstance(a, list) and isinstance(b, list))
        s.append(_check(a + b))
    else:
        s.append(_check(_unary(word, pop())))
    _need(len(s) <= MAX_STACK)
    return s


def run(prog, xs: list[int]) -> Value | None:
    """Execute a program on one input list. None means invalid."""
    stack: list[Value] = [list(xs)]
    try:
        for i in prog:
            stack = step(stack, WORDS[i])
    except Invalid:
        return None
    if len(stack) != 1:
        return None
    out = stack[0]
    vals = [out] if isinstance(out, int) else out
    if any(abs(v) > MAX_OUT for v in vals) or len(vals) > MAX_OUT_LEN:
        return None
    return out
