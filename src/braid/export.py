"""Weights for the browser: int8 per row with a float32 scale, norms as float32.

Layout is described by a manifest: {config, tensors: [{name, shape, kind, offset, scale}]}.
`kind` "i8" stores rows*cols int8 at `offset` and rows float32 at `scale`; "f32" stores floats.
Matrices keep PyTorch's [out, in] layout, the embedding is [vocab, dim].
"""

from __future__ import annotations

import numpy as np
import torch

from .model import Braid


def quantize(model: Braid) -> tuple[dict, bytes]:
    blob, tensors = bytearray(), []

    def put(a: np.ndarray) -> int:
        blob.extend(b"\0" * (-len(blob) % 4))
        at = len(blob)
        blob.extend(a.tobytes())
        return at

    for name, p in model.state_dict().items():
        a = p.numpy().astype("<f4")
        if a.ndim == 1:
            tensors.append(dict(name=name, shape=list(a.shape), kind="f32", offset=put(a)))
            continue
        scale = (np.abs(a).max(1) / 127).astype("<f4")
        q = np.rint(a / np.where(scale > 0, scale, 1)[:, None]).astype(np.int8)
        tensors.append(
            dict(name=name, shape=list(a.shape), kind="i8", scale=put(scale), offset=put(q))
        )
    return {"config": model.config(), "tensors": tensors}, bytes(blob)


def dequantize(manifest: dict, blob: bytes) -> dict[str, torch.Tensor]:
    out = {}
    for t in manifest["tensors"]:
        n = int(np.prod(t["shape"]))
        if t["kind"] == "f32":
            a = np.frombuffer(blob, "<f4", n, t["offset"])
        else:
            q = np.frombuffer(blob, np.int8, n, t["offset"]).reshape(t["shape"])
            a = q * np.frombuffer(blob, "<f4", t["shape"][0], t["scale"])[:, None]
        out[t["name"]] = torch.from_numpy(a.reshape(t["shape"]).astype(np.float32))
    return out
