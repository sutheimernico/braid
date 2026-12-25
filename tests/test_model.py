import numpy as np
import torch

from braid.lang import parse
from braid.model import Braid, Config
from braid.muon import Muon
from braid.tokens import INVENT, PROG, SOLVE, VAL0, WORD0, train_batch

CFG = Config(dim=32, layers=2, heads=2, ff=64)


def test_muon_matches_torch_reference():
    torch.manual_seed(0)
    for shape in ((24, 8), (8, 24)):
        a = torch.nn.Parameter(torch.randn(*shape))
        b = torch.nn.Parameter(a.detach().clone())
        ours = Muon([a], lr=0.02, weight_decay=0.1)
        ref = torch.optim.Muon([b], lr=0.02, weight_decay=0.1)
        for _ in range(3):
            g = torch.randn(*shape)
            a.grad, b.grad = g.clone(), g.clone()
            ours.step()
            ref.step()
        torch.testing.assert_close(a, b, atol=2e-3, rtol=0)  # the reference rounds to bfloat16


def _untrained():
    torch.manual_seed(1)
    m = Braid(CFG)
    for p in m.parameters():
        if p.ndim == 2:
            torch.nn.init.normal_(p, std=0.3)  # zero-init layers would hide cache bugs
    return m


def test_cached_batched_sampling_equals_full_forward():
    """Greedy decoding with left padding and a KV cache must agree with the training pass."""
    m = _untrained()
    prompts = [[SOLVE, VAL0 + 3, PROG], [SOLVE, VAL0, VAL0 + 5, VAL0 - 2, VAL0 + 1, PROG], [INVENT]]
    progs, plen = m.sample(prompts, 1, greedy=True)
    for prompt, prog, n in zip(prompts, progs, plen, strict=True):
        ids = list(prompt)
        for t in range(n):
            logits = m.head(m(torch.tensor([ids])))[0, -1]
            if t == 0:
                logits[-1] = -torch.inf
            assert logits.argmax().item() == prog[t]
            ids.append(WORD0 + int(prog[t]))


def test_word_dropout_never_blocks_ending():
    m = Braid(CFG)
    _, plen = m.sample([[INVENT]], 400, word_dropout=0.5)
    assert plen.min() >= 1 and (plen < 10).any()


def test_loss_only_covers_the_program():
    import numpy as np

    prog = np.zeros((1, 10), np.int8)
    prog[0, :2] = parse("sort rev")
    ids, tgt = train_batch([[SOLVE, VAL0, PROG]], prog, [2])
    assert ids.shape == (1, 5) and (tgt >= 0).sum() == 3
    assert tgt[0, :2].tolist() == [-1, -1]


def test_requested_lengths_are_kept():
    want = np.arange(400) % 10 + 1
    torch.manual_seed(0)
    _, plen = Braid(CFG).sample([[INVENT]], 400, word_dropout=0.5, lengths=want)
    assert (plen == want).all()
