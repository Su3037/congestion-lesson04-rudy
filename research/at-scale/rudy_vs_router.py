"""How well does RUDY predict routed congestion? A reproducible at-scale experiment.

  python3 research/at-scale/rudy_vs_router.py            # writes site/data/atscale.json and research/at-scale/results.md

The six-pin classroom example is too small to ask whether RUDY is a *good predictor*. Here a synthetic but
realistically shaped placement (clustered cells, a Rent-like mix of net degrees, mostly local nets plus a few
long ones) is routed by a small negotiated-congestion global router written for this lesson, and every
estimator is compared with what the router actually used, tile by tile.

The router is deliberately simple and is described here so nobody mistakes it for a production tool:
  * GCell grid nx × ny; every tile boundary is a routing edge with a horizontal or vertical capacity.
  * Each net is split into two-pin connections by a rectilinear minimum spanning tree (Prim, Manhattan distance).
  * Each connection is routed with a pattern router: both L shapes and every single-bend Z shape (horizontal-
    vertical-horizontal and vertical-horizontal-vertical) inside its bounding box, picking the cheapest path.
  * Edge cost = 1 + history + present-congestion penalty (PathFinder style); all nets are ripped up and rerouted
    for several rounds, with history growing on overflowed edges.
Per-tile routed usage = half the usage of every edge on the tile's border (horizontal and vertical kept apart).

Estimators compared (all on the same tiles):
  P      the classroom model: HPWL shared equally over the endpoint tiles (teacher's proxy)
  A      area-weighted RUDY as in DREAMPlace: horizontal map += overlap·w/(w·h) and vertical map += overlap·h/(w·h)
         (one difference: DREAMPlace's epsilon makes a zero-area line net deposit 0; here such a box is widened to one
         tile across its line, so straight two-pin nets are not dropped)
  A+RISA the same, with each net scaled by Cheng's RISA factor for its pin count (DREAMPlace's table)
  pinDensity  pins per tile, a common cheaper proxy, as a baseline

Metrics, over several random placements: Spearman rank correlation with routed usage, and hotspot precision:
of the tiles an estimator ranks in its top 10 %, the share that are also in the router's top 10 %.
SPDX-License-Identifier: MIT
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]

# RISA net-weight table exactly as in DREAMPlace (research/upstream/dreamplace/parameters.h, pinned 4adf954):
# (largest pin count of the band, weight); above 45 pins the weight is 2.7933.
RISA_BANDS = [(3, 1.0), (4, 1.0828), (5, 1.1536), (6, 1.2206), (7, 1.2823), (8, 1.3385), (9, 1.3991), (10, 1.4493),
              (15, 1.6899), (20, 1.8924), (25, 2.0743), (30, 2.2334), (35, 2.3892), (40, 2.5356), (45, 2.6625)]


def risa(k: int) -> float:
    for top, w in RISA_BANDS:
        if k <= top:
            return w
    return 2.7933


# ---------------------------------------------------------------- placement
def make_design(rng, nx=32, ny=24, n_cells=2600, n_nets=2400, n_clusters=7):
    W, H = float(nx), float(ny)  # one unit = one tile
    centers = rng.uniform([3, 3], [W - 3, H - 3], size=(n_clusters, 2))
    spread = rng.uniform(1.2, 3.5, size=n_clusters)
    which = rng.integers(0, n_clusters, size=n_cells)
    bg = rng.random(n_cells) < 0.25  # a quarter of the cells spread over the whole die
    cells = np.where(bg[:, None], rng.uniform([0, 0], [W, H], size=(n_cells, 2)),
                     centers[which] + rng.normal(0, 1, size=(n_cells, 2)) * spread[which, None])
    cells = np.clip(cells, 0, np.nextafter(W, 0))
    cells[:, 1] = np.clip(cells[:, 1], 0, np.nextafter(H, 0))
    # net degrees: about 60 % two-pin, a tail up to 24 pins
    deg = np.minimum(2 + rng.geometric(0.55, size=n_nets) - 1, 24)
    nets = []
    for k in deg:
        seed = rng.integers(n_cells)
        if rng.random() < 0.08:  # a few global nets
            members = rng.choice(n_cells, size=k, replace=False)
        else:  # local nets: k cells drawn from the 60 cells nearest to a random seed cell
            d = np.abs(cells - cells[seed]).sum(1)
            near = np.argpartition(d, 60)[:60]
            members = rng.choice(near, size=k, replace=False)
        nets.append(cells[members])
    return dict(nx=nx, ny=ny, nets=nets)


# ---------------------------------------------------------------- estimators
def tile_of(p, nx, ny):
    return min(max(int(math.floor(p[0])), 0), nx - 1), min(max(int(math.floor(p[1])), 0), ny - 1)


def est_P(d):
    nx, ny = d["nx"], d["ny"]
    m = np.zeros((nx, ny))
    for pins in d["nets"]:
        lo, hi = pins.min(0), pins.max(0)
        hp = (hi - lo).sum()
        (i0, j0), (i1, j1) = tile_of(lo, nx, ny), tile_of(hi, nx, ny)
        m[i0:i1 + 1, j0:j1 + 1] += hp / ((i1 - i0 + 1) * (j1 - j0 + 1))
    return m


def est_A(d, use_risa=False):
    nx, ny = d["nx"], d["ny"]
    Hm, Vm = np.zeros((nx, ny)), np.zeros((nx, ny))
    xs, ys = np.arange(nx), np.arange(ny)
    for pins in d["nets"]:
        lo, hi = pins.min(0), pins.max(0)
        w, h = hi - lo
        wt = risa(len(pins)) if use_risa else 1.0
        # widen a degenerate box to one tile around its line, as an epsilon would
        if w < 1e-9:
            lo[0], hi[0] = lo[0] - 0.5, hi[0] + 0.5
        if h < 1e-9:
            lo[1], hi[1] = lo[1] - 0.5, hi[1] + 0.5
        bw, bh = hi - lo
        ox = np.clip(np.minimum(xs + 1, hi[0]) - np.maximum(xs, lo[0]), 0, None)
        oy = np.clip(np.minimum(ys + 1, hi[1]) - np.maximum(ys, lo[1]), 0, None)
        ov = np.outer(ox, oy)
        Hm += wt * ov * w / (bw * bh)
        Vm += wt * ov * h / (bw * bh)
    return Hm, Vm


def est_pins(d):
    m = np.zeros((d["nx"], d["ny"]))
    for pins in d["nets"]:
        for p in pins:
            i, j = tile_of(p, d["nx"], d["ny"])
            m[i, j] += 1
    return m


# ---------------------------------------------------------------- router
def mst_edges(pts):
    n = len(pts)
    inT = np.zeros(n, bool); inT[0] = True
    best = np.abs(pts - pts[0]).sum(1); parent = np.zeros(n, int)
    out = []
    for _ in range(n - 1):
        b = np.where(inT, np.inf, best); v = int(np.argmin(b)); inT[v] = True
        out.append((parent[v], v))
        dv = np.abs(pts - pts[v]).sum(1); upd = (~inT) & (dv < best)
        best[upd] = dv[upd]; parent[upd] = v
    return out


def seg_h(j, i0, i1):  # horizontal run in row j from tile column i0 to i1: crosses edges (i, j) for i in [min, max)
    a, b = sorted((i0, i1)); return ("h", j, a, b)


def seg_v(i, j0, j1):
    a, b = sorted((j0, j1)); return ("v", i, a, b)


def patterns(s, t, nx, ny, detour=3):
    (i0, j0), (i1, j1) = s, t
    out = [[seg_h(j0, i0, i1), seg_v(i1, j0, j1)], [seg_v(i0, j0, j1), seg_h(j1, i0, i1)]]
    for im in range(min(i0, i1) + 1, max(i0, i1)):
        out.append([seg_h(j0, i0, im), seg_v(im, j0, j1), seg_h(j1, im, i1)])
    for jm in range(min(j0, j1) + 1, max(j0, j1)):
        out.append([seg_v(i0, j0, jm), seg_h(jm, i0, i1), seg_v(i1, jm, j1)])
    # detours: U shapes that leave the bounding box by up to `detour` tiles (what a router does around a hotspot)
    lo_j, hi_j, lo_i, hi_i = min(j0, j1), max(j0, j1), min(i0, i1), max(i0, i1)
    for jm in [*range(max(0, lo_j - detour), lo_j), *range(hi_j + 1, min(ny, hi_j + detour + 1))]:
        if i0 != i1: out.append([seg_v(i0, j0, jm), seg_h(jm, i0, i1), seg_v(i1, jm, j1)])
    for im in [*range(max(0, lo_i - detour), lo_i), *range(hi_i + 1, min(nx, hi_i + detour + 1))]:
        if j0 != j1: out.append([seg_h(j0, i0, im), seg_v(im, j0, j1), seg_h(j1, im, i1)])
    return out


def route(d, cap_h, cap_v, rounds=6, detour=3):
    nx, ny = d["nx"], d["ny"]
    # uh[i, j]: edge between tile (i, j) and (i+1, j);  uv[i, j]: edge between (i, j) and (i, j+1)
    uh, uv = np.zeros((nx - 1, ny)), np.zeros((nx, ny - 1))
    hh, hv = np.zeros_like(uh), np.zeros_like(uv)
    conns = []
    for pins in d["nets"]:
        tiles = np.array([tile_of(p, nx, ny) for p in pins])
        uniq = np.unique(tiles, axis=0)
        if len(uniq) > 1:
            conns += [(tuple(uniq[a]), tuple(uniq[b])) for a, b in mst_edges(uniq.astype(float))]
    chosen = [None] * len(conns)

    def apply(path, sgn):
        for k, a, b, c in path:
            if k == "h": uh[b:c, a] += sgn
            else: uv[a, b:c] += sgn

    def cost(path, pf):
        tot = 0.0
        for k, a, b, c in path:
            if k == "h":
                u, hist, cap = uh[b:c, a], hh[b:c, a], cap_h
            else:
                u, hist, cap = uv[a, b:c], hv[a, b:c], cap_v
            over = np.maximum(0, u + 1 - cap)
            tot += float(((1 + hist) * (1 + pf * over)).sum())
        return tot

    for r in range(rounds):
        pf = 0.5 * (2 ** r)
        for n, (s, t) in enumerate(conns):
            if chosen[n] is not None: apply(chosen[n], -1)
            pats = patterns(s, t, nx, ny, detour)
            chosen[n] = min(pats, key=lambda p: cost(p, pf))
            apply(chosen[n], +1)
        hh += np.maximum(0, uh - cap_h) > 0
        hv += np.maximum(0, uv - cap_v) > 0
    # per-tile usage: half of each border edge
    th, tv = np.zeros((nx, ny)), np.zeros((nx, ny))
    th[:-1, :] += uh / 2; th[1:, :] += uh / 2
    tv[:, :-1] += uv / 2; tv[:, 1:] += uv / 2
    ovf = float(np.maximum(0, uh - cap_h).sum() + np.maximum(0, uv - cap_v).sum())
    return th, tv, ovf, len(conns)


# ---------------------------------------------------------------- metrics
def rank(a):
    r = np.empty(len(a)); order = np.argsort(a, kind="mergesort")
    r[order] = np.arange(len(a))
    # average ties
    vals, inv, cnt = np.unique(a, return_inverse=True, return_counts=True)
    sums = np.bincount(inv, r); return (sums / cnt)[inv]


def spearman(x, y):
    rx, ry = rank(x.ravel()), rank(y.ravel())
    return float(np.corrcoef(rx, ry)[0, 1])


def hotspot_precision(est, ref, frac=0.10):
    k = max(1, int(round(frac * est.size)))
    a = set(np.argsort(-est.ravel(), kind="mergesort")[:k]); b = set(np.argsort(-ref.ravel(), kind="mergesort")[:k])
    return len(a & b) / k


def main(seeds=(1, 2, 3, 4, 5, 6, 7, 8)):
    rows, keep = [], None
    for sd in seeds:
        rng = np.random.default_rng(sd)
        d = make_design(rng)
        P = est_P(d); AH, AV = est_A(d); RH, RV = est_A(d, True); PD = est_pins(d)
        # capacities chosen so the average edge is about 70 % used by the A estimate: some hotspots overflow
        cap_h = cap_v = 0.0
        cap_h = max(4.0, round(float(np.percentile(AH, 75)) * 1.0))
        cap_v = max(4.0, round(float(np.percentile(AV, 75)) * 1.0))
        th, tv, ovf, nconn = route(d, cap_h, cap_v)
        routed = th + tv
        # ablation: what part of the mismatch comes from detours, and what from the uniform-spread assumption itself?
        nd = sum(route(d, cap_h, cap_v, detour=0)[:2])                  # negotiated, but every path stays in its box
        fl = sum(route(d, 1e9, 1e9, rounds=1, detour=0)[:2])            # no congestion: each connection takes its first L
        busy_of = lambda ref: ref >= np.median(ref)
        abl = {name: {"hotspot10": hotspot_precision(P, ref), "spearmanBusy": spearman(P[busy_of(ref)], ref[busy_of(ref)])}
               for name, ref in (("firstL", fl), ("inBox", nd), ("full", routed))}
        busy = routed >= np.median(routed)
        est = {"P": P, "A": AH + AV, "A+RISA": RH + RV, "pinDensity": PD}
        r = {"seed": sd, "nets": len(d["nets"]), "pins": int(sum(len(p) for p in d["nets"])), "connections": nconn,
             "capH": cap_h, "capV": cap_v, "routedOverflow": ovf,
             "spearman": {k: spearman(v, routed) for k, v in est.items()},
             "hotspot10": {k: hotspot_precision(v, routed) for k, v in est.items()},
             "spearmanBusy": {k: spearman(v[busy], routed[busy]) for k, v in est.items()},
             "directional": {"H": spearman(RH, th), "V": spearman(RV, tv)}, "ablation": abl,
             "sum": {"routedWire": float(routed.sum()), "P": float(P.sum()), "A": float((AH + AV).sum()), "A+RISA": float((RH + RV).sum())}}
        rows.append(r); print(sd, r['routedOverflow'], {k: round(v, 3) for k, v in r["spearmanBusy"].items()}, {k: round(v, 2) for k, v in r["hotspot10"].items()}, flush=True)
        if keep is None:
            keep = {"nx": d["nx"], "ny": d["ny"], "routed": routed.round(2).tolist(), "P": P.round(2).tolist(),
                    "A+RISA": (RH + RV).round(2).tolist(), "pinDensity": PD.tolist()}
    def stat(key, name):
        v = np.array([r[key][name] for r in rows]); return {"mean": round(float(v.mean()), 3), "min": round(float(v.min()), 3), "max": round(float(v.max()), 3)}
    names = ["P", "A", "A+RISA", "pinDensity"]
    summary = {"spearman": {n: stat("spearman", n) for n in names}, "spearmanBusy": {n: stat("spearmanBusy", n) for n in names}, "hotspot10": {n: stat("hotspot10", n) for n in names},
               "directional": {n: stat("directional", n) for n in ("H", "V")},
               "ablation": {a: {m: (lambda v: {"mean": round(float(v.mean()), 3), "min": round(float(v.min()), 3), "max": round(float(v.max()), 3)})(np.array([r["ablation"][a][m] for r in rows]))
                                for m in ("hotspot10", "spearmanBusy")} for a in ("firstL", "inBox", "full")}}
    out = {"about": "RUDY estimators vs a simple negotiated-congestion pattern router on synthetic clustered placements; see research/at-scale/rudy_vs_router.py",
           "grid": [32, 24], "seeds": list(seeds), "summary": summary, "runs": rows, "example": keep}
    (ROOT / "site" / "data" / "atscale.json").write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8")
    md = ["# RUDY vs a router: results", "", f"{len(seeds)} synthetic placements, 32 × 24 tiles, about 2400 nets each. Mean (min to max) over placements.", "",
          "| estimator | Spearman ρ, all tiles | ρ, busiest half | top-10 % hotspot precision |", "| --- | --- | --- | --- |"]
    for n in names:
        s, b, h = summary["spearman"][n], summary["spearmanBusy"][n], summary["hotspot10"][n]
        md.append(f"| {n} | {s['mean']:.3f} ({s['min']:.3f} to {s['max']:.3f}) | {b['mean']:.3f} ({b['min']:.3f} to {b['max']:.3f}) | {h['mean']:.2f} ({h['min']:.2f} to {h['max']:.2f}) |")
    md += ["", "Ablation, model P against three versions of the router (mean over placements):", "",
           "| router | ρ, busiest half | top-10 % hotspot precision |", "| --- | --- | --- |"]
    for a, label in (("firstL", "no congestion, each connection takes its first L"), ("inBox", "negotiated, paths stay inside the box"), ("full", "negotiated, detours up to 3 tiles allowed")):
        md.append(f"| {label} | {summary['ablation'][a]['spearmanBusy']['mean']:.3f} | {summary['ablation'][a]['hotspot10']['mean']:.2f} |")
    md += ["", f"Directional (A+RISA horizontal map vs routed horizontal usage): ρ = {summary['directional']['H']['mean']:.3f}; vertical: ρ = {summary['directional']['V']['mean']:.3f}.", ""]
    (ROOT / "research" / "at-scale" / "results.md").write_text("\n".join(md), encoding="utf-8")


if __name__ == "__main__":
    main()
