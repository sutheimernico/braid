import numpy as np
import torch

from braid.dream import DreamCfg, closeness, dream
from braid.evaluate import Bench
from braid.model import Braid, Config

CFG = DreamCfg(rounds=3, samples=32, steps=1, batch=8)


def task(name):
    b = Bench()
    i = b.names.index(name)
    return b.x[i], b.xn[i], b.y[i], b.yn[i]


def test_closeness():
    want = np.zeros((1, 2, 8), np.int16)
    want[0, :, :2] = [[1, 2], [3, 4]]
    n = np.array([[2, 2]], np.int8)
    half = want.copy()
    half[0, :, 0] += 1
    assert closeness(want, n, want, n)[0] == 1
    assert closeness(half, n, want, n)[0] == 0.5
    assert closeness(want, np.array([[-1, -2]], np.int8), want, n)[0] == 0


def test_dreaming_leaves_the_original_weights_alone():
    torch.manual_seed(0)
    m = Braid(Config(dim=32, layers=1, heads=2, ff=64))
    before = {k: v.clone() for k, v in m.state_dict().items()}
    res = dream(m, *task("median, upper"), seed=0, cfg=CFG)
    assert res["prog"] is None and res["samples"] == 96 and len(res["rounds"]) == 3
    assert all(torch.equal(v, before[k]) for k, v in m.state_dict().items())


def test_only_the_shown_examples_are_used():
    torch.manual_seed(0)
    m = Braid(Config(dim=32, layers=1, heads=2, ff=64))
    x, xn, y, yn = task("median, upper")
    y2 = y.copy()
    y2[4:] = 7  # corrupt every hidden answer
    a = dream(m, x, xn, y, yn, seed=1, cfg=CFG)
    assert a == dream(m, x, xn, y2, yn, seed=1, cfg=CFG)
