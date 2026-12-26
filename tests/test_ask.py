import numpy as np

from braid.ask import answers, interview
from braid.lang import parse


def pool():
    x = np.zeros((3, 6), np.int16)
    x[0, :3], x[1, :3], x[2, :3] = [1, 2, 3], [3, 1, 2], [2, 2, 2]
    return x, np.full(3, 3, np.int8)


def test_asks_the_input_that_tells_programs_apart_and_drops_the_wrong_one():
    x, xn = pool()  # sorting and reversing only differ from each other on some inputs
    fits = [(parse("rev"), 1.0), (parse("sort"), 2.0)]
    y, yn, ok = answers(parse("sort"), x, xn)
    assert ok.all()
    best, asked = interview(fits, x, xn, lambda q: (y[q], yn[q]), 2)
    assert best == [parse("rev"), parse("sort"), parse("sort")]
    assert len(asked) == 1 and asked[0] != 2  # both leave 2 2 2 alone: a useless question


def test_no_question_when_all_programs_agree():
    x, xn = pool()
    fits = [(parse("sort"), 1.0), (parse("sort sort"), 2.0)]
    best, asked = interview(fits, x, xn, lambda q: 1 / 0, 3)
    assert not asked and best == [parse("sort")] * 4


def test_nothing_left_is_no_answer():
    x, xn = pool()
    y, yn, _ = answers(parse("sort"), x, xn)
    fits = [(parse("rev"), 1.0), (parse("rev rev"), 2.0)]
    best, _ = interview(fits, x[:1], xn[:1], lambda q: (y[q] * 0, yn[q]), 1)
    assert best[-1] is None
