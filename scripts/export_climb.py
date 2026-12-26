"""Write everything the web page reads into web/public/data (second version).

uv run python scripts/export_climb.py runs/climb-braid-s0 --arms runs/climb-braid-s1 ...
The first run is the one shown on the page.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from braid import state as S
from braid.climb import load
from braid.export import dequantize, quantize
from braid.gate import random_inputs
from braid.lang import N_WORDS, WORDS, run, show
from braid.policy import Policy, PolicyConfig
from braid.search import solve_many
from braid.vm import run_batch

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web/public/data"
FIX = ROOT / "web/src/engine/fixtures.json"


def read(d: Path):
    rows = [json.loads(x) for x in (d / "log.jsonl").read_text().splitlines()]
    return [r for r in rows if "eval" not in r], [r for r in rows if "eval" in r]


def thin(steps, n=120):
    """Average the per-round log into at most n points."""
    out = []
    for part in np.array_split(np.arange(len(steps)), min(n, len(steps))):
        chunk = [steps[i] for i in part]
        row = {k: chunk[-1][k] for k in ("spent", "round", "known", "shortened", "mean_len")}
        for k in ("fresh", "detours", "shorter", "rate", "loss"):
            vals = [c[k] for c in chunk if c.get(k) is not None]
            row[k] = round(float(np.mean(vals)), 4) if vals else 0
        out.append(row)
    return out


def shortcuts(steps, n=24):
    """Real programs that the search replaced by shorter ones with the same behaviour."""
    all_ = [(s["spent"], *map(show, s["best"])) for s in steps if s.get("best")]
    pick = np.linspace(0, len(all_) - 1, min(n, len(all_))).astype(int) if all_ else []
    return [dict(spent=t, before=a, after=b) for t, a, b in (all_[i] for i in pick)]


def asking(hero: Path, arms: list[Path], opened: int = 500):
    """Scores with questions, and the tasks where one question turns wrong into right."""
    get = lambda d: json.loads((d / f"ask-bench-{opened}.json").read_text())  # noqa: E731
    short = lambda r: {k: r[k] for k in ("chosen", "random")}  # noqa: E731
    out = {}
    for d in arms:
        arm = json.loads((d / "config.json").read_text())["arm"]
        out.setdefault(arm, []).append(short(get(d)))
    rows = [r["chosen"]["right"] for r in get(hero)["rows"]]
    # The page runs rounded weights. They flip a near tie on task 57, which is then right at once.
    helps = [i for i, r in enumerate(rows) if not r[0] and r[1] and i != 57]
    return dict(opened=opened, arms=out, blind=short(get(ROOT / "data")), helps=helps)


def fixtures():
    """Reference values for the TypeScript engine: interpreter, features, network, search."""
    rng = np.random.default_rng(5)
    vm = []
    while len(vm) < 600:
        prog = rng.integers(0, N_WORDS, rng.integers(1, 8)).tolist()
        xs = rng.integers(-9, 10, rng.integers(2, 7)).tolist()
        out = run(prog, xs)
        if out is not None or rng.random() < 0.05:
            vm.append([show(prog), xs, out])
    torch.manual_seed(0)
    m = Policy(PolicyConfig(dim=32, layers=2, heads=2, ff=48, val=8, slot=16))
    for p in m.parameters():
        if p.ndim == 2:
            torch.nn.init.normal_(p, std=0.2)
    manifest, blob = quantize(m)
    m.load_state_dict(dequantize(manifest, blob))
    m.eval()
    x, xn = random_inputs(rng, (60, S.K))
    plen = rng.integers(1, 4, 60).astype(np.int8)
    progs, ok = S.random_programs(9, x, xn, plen)
    x, xn, progs, plen = x[ok][:20], xn[ok][:20], progs[ok][:20], plen[ok][:20]
    y, yn = run_batch(progs, plen, x, xn)
    kind, vals, _, _ = S.trace(progs, plen, x, xn)
    with torch.no_grad():
        word, left = m(torch.from_numpy(kind[:12]), torch.from_numpy(vals[:12]))
    found = solve_many(m, x, xn, y, yn, opened=40, width=1)

    def value(row, n):
        return int(row[0]) if n == -1 else row[:n].tolist()

    tasks = [
        dict(examples=[[x[i, e, : xn[i, e]].tolist(), value(y[i, e], yn[i, e])] for e in range(4)],
             source=progs[i, : plen[i]].tolist(), prog=f.prog, opened=f.opened)
        for i, f in enumerate(found)
    ]  # fmt: skip
    return dict(words=WORDS, vm=vm, tasks=tasks, model=dict(manifest=manifest, hex=blob.hex()),
                rows=[dict(kind=kind[i].tolist(), vals=vals[i].tolist(), word=word[i].tolist(),
                           left=left[i].tolist()) for i in range(12)])  # fmt: skip


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("hero", type=Path)
    ap.add_argument("--arms", type=Path, nargs="*", default=[])
    ap.add_argument("--note", default="", help="shown on the page, e.g. DEVELOPMENT DATA")
    a = ap.parse_args()
    (DATA / "models").mkdir(parents=True, exist_ok=True)
    steps, evals = read(a.hero)
    ages = []
    for i, e in enumerate(evals):
        model, _ = load(a.hero / f"age{i:02}.pt")
        manifest, blob = quantize(model)
        (DATA / f"models/age{i:02}.bin").write_bytes(blob)
        tasks = [[r, f, n, show(p) if p else None] for r, f, n, p in e["bench"]["tasks"]]
        ages.append(dict(file=f"models/age{i:02}.bin", bytes=len(blob), spent=e["spent"],
                         known=e["known"], solved=e["bench"]["solved"], tasks=tasks))  # fmt: skip
    cfg = json.loads((a.hero / "config.json").read_text())
    arms = {}
    dirs = list({p.resolve(): p for p in [a.hero, *a.arms]}.values())
    for d in dirs:
        c = json.loads((d / "config.json").read_text())
        final, eight = d / "final.json", d / "eight.json"
        arms.setdefault(c["arm"], []).append(
            dict(seed=c["seed"], curve=[[e["spent"], e["bench"]["solved"]] for e in read(d)[1]],
                 budgets=json.loads(final.read_text())["bench"] if final.exists() else {},
                 eight=json.loads(eight.read_text()) if eight.exists() else {})
        )  # fmt: skip
    blind = json.loads((ROOT / "data/blind.json").read_text())
    more = json.loads((ROOT / "data/blind_eight.json").read_text())
    res = dict(
        note=a.note, params=cfg["params"], minutes=cfg["minutes"],
        opened=50, width=1, words=N_WORDS,
        manifest=manifest, ages=ages, arms=arms, log=thin(steps), shortcuts=shortcuts(steps),
        tasks=[
            dict(name=r["name"], examples=[
                [r["x"][j][: r["xn"][j]],
                 r["y"][j][0] if r["yn"][j] == -1 else r["y"][j][: r["yn"][j]]]
                for j in range(20)])
            for r in json.loads((ROOT / "src/braid/bench.json").read_text())
        ],
        blind={k.split("@")[1]: v for k, v in blind.items() if k.startswith("bench@")},
        blind_eight=more, ask=asking(a.hero, dirs),
    )  # fmt: skip
    (DATA / "run.json").write_text(json.dumps(res, separators=(",", ":")))
    FIX.write_text(json.dumps(fixtures(), separators=(",", ":")))
    print(len(ages), "ages,", sum(x["bytes"] for x in ages) // 1000, "kB of weights")
