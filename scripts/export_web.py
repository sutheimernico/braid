"""Write everything the web page reads into web/public/data.

uv run python scripts/export_web.py runs/selfplay-s0 --arms runs/random-s0 runs/flood-s0 ...
The first run is the one shown on the page; naming it again under --arms does no harm.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from braid.evaluate import Bench
from braid.export import dequantize, quantize
from braid.lang import MAX_IN_LEN, N_WORDS, WORDS, run, show
from braid.loop import load
from braid.model import Braid, Config
from braid.tokens import INVENT, encode_task

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web/public/data"
FIX = ROOT / "web/src/engine/fixtures.json"


STANDBY = 19_627  # seconds the laptop slept during the main runs, see docs/experiments.md


def read(run_dir: Path):
    rows = [json.loads(x) for x in (run_dir / "log.jsonl").read_text().splitlines()]
    timed, slept = [r for r in rows if "seconds" in r], 0
    raw = [r["seconds"] for r in timed]
    for i, r in enumerate(timed):
        if i and raw[i] - raw[i - 1] > STANDBY:
            slept = STANDBY  # the clock kept running, the training did not
        r["seconds"] -= slept
    return [r for r in rows if "it" in r and "eval" not in r], [r for r in rows if "eval" in r]


def thin(steps, n=160):
    """Average the per-iteration log into at most n points."""
    keys = ["invalid", "trivial", "new_invented", "new_hindsight", "rate", "any", "loss"]
    last = ["it", "compute", "known", "known_len", "programs_run", "cap"]
    out = []
    for part in np.array_split(np.arange(len(steps)), min(n, len(steps))):
        chunk = [steps[i] for i in part]
        row = {k: chunk[-1][k] for k in last}
        for k in keys:
            vals = [c[k] for c in chunk if k in c]
            row[k] = round(float(np.mean(vals)), 4) if vals else None
        out.append(row)
    return out


def curve(evals):
    return [
        {"it": e["it"], "compute": e["compute"], "seconds": e["seconds"],
         "pass1": e["eval"]["pass1"], "solved": e["eval"]["solved"]}
        for e in evals
    ]  # fmt: skip


def near_misses(run_dir: Path) -> set[int]:
    """Benchmark tasks for which a training program is not identical, but still scores as right.

    The gate bans equal output on all 48 probes; the benchmark judges 20 examples. A program that
    differs only on rare inputs can therefore be both allowed in training and right on the test.
    """
    b, mem = Bench(), np.load(run_dir / "memory.npz")
    both = np.unique(np.c_[mem["progs"], mem["plen"]], axis=0)
    progs, plen = np.ascontiguousarray(both[:, :-1]), np.ascontiguousarray(both[:, -1])
    return {
        i
        for i in range(len(b.names))
        if b.judge(np.full(len(progs), i), progs, plen)[1].any()
    }


def fixtures():
    """Reference values for the TypeScript engine: interpreter, tokenizer, quantized model."""
    rng = np.random.default_rng(5)
    vm = []
    while len(vm) < 600:
        prog = rng.integers(0, N_WORDS, rng.integers(1, 8)).tolist()
        xs = rng.integers(-9, 10, rng.integers(2, MAX_IN_LEN + 1)).tolist()
        out = run(prog, xs)
        if out is not None or rng.random() < 0.05:
            vm.append([show(prog), xs, out])
    torch.manual_seed(0)
    m = Braid(Config(dim=32, layers=2, heads=2, ff=48))
    for p in m.parameters():
        if p.ndim == 2:
            torch.nn.init.normal_(p, std=0.3)
    manifest, blob = quantize(m)
    m.load_state_dict(dequantize(manifest, blob))
    x = np.array([[3, 1, 2, 0, 0, 0], [5, 9, 0, 0, 0, 0]])
    y = np.array([[2, 1, 3] + [0] * 5, [14] + [0] * 7])
    prompts = [encode_task(x, [3, 2], y, [3, -1]), [INVENT]]
    cases = []
    for p in prompts:
        prog, n = m.sample([p], 1, greedy=True)
        with torch.no_grad():
            logits = m.head(m(torch.tensor([p])))[0, -1].tolist()
        cases.append(dict(prompt=p, logits=logits, greedy=prog[0, : n[0]].tolist()))
    task = {"x": [[3, 1, 2], [5, 9]], "y": [[2, 1, 3], 14]}
    return dict(words=WORDS, vm=vm, task=task, model=dict(manifest=manifest, hex=blob.hex()),
                cases=cases)  # fmt: skip


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("hero", type=Path)
    ap.add_argument("--arms", type=Path, nargs="*", default=[])
    ap.add_argument("--note", default="", help="shown on the page, e.g. DEVELOPMENT DATA")
    a = ap.parse_args()
    (DATA / "models").mkdir(parents=True, exist_ok=True)
    steps, evals = read(a.hero)
    ages, params = [], 0
    for i, (e, ck) in enumerate(zip(evals, sorted(a.hero.glob("ckpt_*.pt")), strict=True)):
        model, info = load(ck)
        assert info["it"] == e["it"]
        params = model.n_params()
        manifest, blob = quantize(model)
        model.load_state_dict(dequantize(manifest, blob))
        torch.manual_seed(0)
        # As in training: lengths spread evenly up to the limit of that time.
        cap = max([2, *(s["cap"] for s in steps if s["it"] < e["it"])])
        want = np.arange(24) % cap + 1
        progs, plen = model.sample([[INVENT]], 24, lengths=want)
        (DATA / f"models/age{i:02}.bin").write_bytes(blob)
        ages.append(
            dict(file=f"models/age{i:02}.bin", bytes=len(blob), it=e["it"], compute=e["compute"],
                 seconds=e["seconds"], cap=cap,
                 pass1=e["eval"]["pass1"], solved=e["eval"]["solved"], tries=e["eval"]["tasks"],
                 answers=[show(p) if p else None for p in e["eval"]["answers"]],
                 inventions=[show(p[:n]) for p, n in zip(progs, plen, strict=True)])
        )  # fmt: skip
    meta = json.loads((a.hero / "meta.json").read_text())
    bench = json.loads((ROOT / "src/braid/bench.json").read_text())
    arms = {}
    # The shown run may be listed again under --arms; counted twice it would fake a second seed.
    for d in {p.resolve(): p for p in [a.hero, *a.arms]}.values():
        m = json.loads((d / "meta.json").read_text())
        s, ev = read(d)
        near = sorted(near_misses(d))
        clean = [t for i, t in enumerate(ev[-1]["eval"]["tasks"]) if i not in near]
        arms.setdefault(m["name"], []).append(
            dict(seed=m["seed"], curve=curve(ev), log=thin(s), near=near,
                 solved_clean=sum(t > 0 for t in clean) / len(clean))
        )  # fmt: skip
        full = " (memory full)" if s[-1]["known"] >= m["hyper"]["max_known"] else ""
        end = ev[-1]["eval"]
        print(f"{d.name}: solved {end['solved']:.2f}, pass@1 {end['pass1']:.2f}, "
              f"{len(near)} near misses, {sum(t > 0 for t in clean)}/{len(clean)} without them, "
              f"limit {s[-1]['cap']}, known {s[-1]['known']}{full}")  # fmt: skip
    path = ROOT / "data/dreams.json"
    dreams = json.loads(path.read_text()) if path.exists() else None
    if dreams and Path(dreams["ckpt"]).resolve().parent != a.hero.resolve():
        print("dreams.json belongs to another run and is left out")
        dreams = None
    res = dict(
        note=a.note, params=params, k=evals[0]["eval"]["k"], seed=meta["seed"], manifest=manifest,
        ages=ages, arms=arms, log=thin(steps),
        tasks=[
            dict(name=r["name"], examples=[
                [r["x"][j][: r["xn"][j]],
                 r["y"][j][0] if r["yn"][j] == -1 else r["y"][j][: r["yn"][j]]]
                for j in range(20)])
            for r in bench
        ],
        baselines=json.loads((ROOT / "data/baselines.json").read_text()),
        dreams=dreams,
    )  # fmt: skip
    (DATA / "run.json").write_text(json.dumps(res, separators=(",", ":")))
    FIX.parent.mkdir(parents=True, exist_ok=True)
    FIX.write_text(json.dumps(fixtures(), separators=(",", ":")))
    print(len(ages), "ages,", sum(x["bytes"] for x in ages) // 1000, "kB of weights")
