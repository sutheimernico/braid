import torch

from braid.export import dequantize, quantize
from braid.model import Braid, Config


def test_roundtrip_error_is_within_half_a_step():
    torch.manual_seed(0)
    m = Braid(Config(dim=32, layers=1, heads=2, ff=64))
    torch.nn.init.normal_(m.head.weight, std=0.1)
    back = dequantize(*quantize(m))
    for name, p in m.state_dict().items():
        step = p.abs().max(-1, keepdim=True).values / 127 if p.ndim == 2 else torch.tensor(0.0)
        assert ((p - back[name]).abs() <= step * 0.5001 + 1e-9).all(), name
