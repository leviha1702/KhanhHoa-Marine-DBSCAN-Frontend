"""Sinh dữ liệu mẫu cho giao diện (public/mock) từ CSV GLORYS12V1.

Chỉ phục vụ giao diện giai đoạn dữ liệu giả lập: nhãn cụm và chỉ số được tính bằng một bản
DBSCAN numpy đơn giản để bản đồ trông thật, KHÔNG phải thuật toán PHP chính thức của backend.

Cách chạy: python scripts/generate-mock-data.py <đường dẫn CSV> public/mock
"""
import json
import os
import sys

import numpy as np
import pandas as pd

SRC, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(42)

df = pd.read_csv(SRC)
cells = (
    df[["row", "col", "latitude", "longitude"]]
    .drop_duplicates(["row", "col"])
    .sort_values(["row", "col"])
    .reset_index(drop=True)
)
n = len(cells)
rows, cols = cells.row.to_numpy(), cells.col.to_numpy()
index = {(r, c): i for i, (r, c) in enumerate(zip(rows, cols))}
months = sorted(df.time.unique())

adj = [[] for _ in range(n)]
for i in range(n):
    for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        j = index.get((rows[i] + dr, cols[i] + dc))
        if j is not None:
            adj[i].append(j)


def within_hops(h):
    res = []
    for i in range(n):
        seen, frontier = {i}, [i]
        for _ in range(h):
            nxt = []
            for u in frontier:
                for v in adj[u]:
                    if v not in seen:
                        seen.add(v)
                        nxt.append(v)
            frontier = nxt
        seen.discard(i)
        res.append(np.array(sorted(seen), dtype=int))
    return res


HOPS2 = within_hops(2)


def zscore(a):
    return (a - a.mean()) / (a.std() or 1.0)


def dbscan(neigh, min_pts):
    labels = np.full(n, -2)
    cid = 0
    for i in range(n):
        if labels[i] != -2:
            continue
        if len(neigh[i]) + 1 < min_pts:
            labels[i] = -1
            continue
        labels[i] = cid
        queue = list(neigh[i])
        while queue:
            j = queue.pop()
            if labels[j] == -1:
                labels[j] = cid
            if labels[j] != -2:
                continue
            labels[j] = cid
            if len(neigh[j]) + 1 >= min_pts:
                queue.extend(neigh[j])
        cid += 1
    return labels


def pairwise(x):
    d = x[:, None, :] - x[None, :, :]
    return np.sqrt((d * d).sum(-1))


def silhouette(dist, labels):
    mask = labels >= 0
    ks = sorted(set(labels[mask]))
    if len(ks) < 2:
        return None
    idx = np.where(mask)[0]
    lab = labels[idx]
    d = dist[np.ix_(idx, idx)]
    s = []
    for p in range(len(idx)):
        same = lab == lab[p]
        if same.sum() <= 1:
            s.append(0.0)
            continue
        a = d[p, same].sum() / (same.sum() - 1)
        b = min(d[p, lab == k].mean() for k in ks if k != lab[p])
        s.append((b - a) / max(a, b))
    return float(np.mean(s))


def davies_bouldin(x, labels):
    ks = sorted(set(labels[labels >= 0]))
    if len(ks) < 2:
        return None
    cent = np.array([x[labels == k].mean(0) for k in ks])
    sc = np.array([np.linalg.norm(x[labels == k] - cent[i], axis=1).mean() for i, k in enumerate(ks)])
    worst = []
    for i in range(len(ks)):
        worst.append(max((sc[i] + sc[j]) / np.linalg.norm(cent[i] - cent[j]) for j in range(len(ks)) if j != i))
    return float(np.mean(worst))


def fragments(labels):
    ks = sorted(set(labels[labels >= 0]))
    if not ks:
        return 0.0
    counts = []
    for k in ks:
        members = set(np.where(labels == k)[0])
        seen, comp = set(), 0
        for s in members:
            if s in seen:
                continue
            comp += 1
            stack = [s]
            seen.add(s)
            while stack:
                u = stack.pop()
                for v in adj[u]:
                    if v in members and v not in seen:
                        seen.add(v)
                        stack.append(v)
        counts.append(comp)
    return float(np.mean(counts))


def ari(a, b):
    ua, ia = np.unique(a, return_inverse=True)
    ub, ib = np.unique(b, return_inverse=True)
    table = np.zeros((len(ua), len(ub)))
    np.add.at(table, (ia, ib), 1)
    comb = lambda x: x * (x - 1) / 2
    s_ij = comb(table).sum()
    s_a, s_b = comb(table.sum(1)).sum(), comb(table.sum(0)).sum()
    exp = s_a * s_b / comb(len(a))
    mx = (s_a + s_b) / 2
    return float((s_ij - exp) / (mx - exp)) if mx != exp else 1.0


def relabel(labels):
    """Đánh số cụm theo kích thước giảm dần để màu ổn định giữa các tháng."""
    ks = [k for k in sorted(set(labels)) if k >= 0]
    order = sorted(ks, key=lambda k: -(labels == k).sum())
    mapping = {k: i for i, k in enumerate(order)}
    return np.array([mapping.get(k, -1) for k in labels])


METHODS = {
    "baseline": {"min_pts": 8, "w_t": 1.0, "w_s": 1.0, "w_x": 0.0},
    "spatial": {"min_pts": 10, "w_t": 1.0, "w_s": 1.0, "w_x": 0.5},
    "network": {"min_pts": 5, "w_t": 1.0, "w_s": 1.0, "w_x": 0.0},
}
EPS_GRID = np.round(np.linspace(0.06, 0.6, 28), 3)

lat_z, lon_z = zscore(cells.latitude.to_numpy()), zscore(cells.longitude.to_numpy())
os.makedirs(f"{OUT}/regions/1/values", exist_ok=True)
for m in METHODS:
    os.makedirs(f"{OUT}/regions/1/labels/{m}", exist_ok=True)

runs, prev = [], {m: None for m in METHODS}
t_all, s_all = df.thetao.to_numpy(), df.so.to_numpy()
for month in months:
    md = df[df.time == month].set_index(["row", "col"]).reindex(list(zip(rows, cols)))
    t, s = md.thetao.to_numpy(), md.so.to_numpy()
    u, v = md.uo.fillna(0).to_numpy(), md.vo.fillna(0).to_numpy()
    with open(f"{OUT}/regions/1/values/{month}.json", "w") as f:
        json.dump({"t": np.round(t, 2).tolist(), "s": np.round(s, 2).tolist(),
                   "u": np.round(u, 3).tolist(), "v": np.round(v, 3).tolist()}, f, separators=(",", ":"))
    ts = np.column_stack([zscore(t), zscore(s)])
    d_ts = pairwise(ts)
    feats = {
        "baseline": ts,
        "spatial": np.column_stack([ts, 0.5 * lat_z, 0.5 * lon_z]),
        "network": ts,
    }
    dists = {"baseline": d_ts, "spatial": pairwise(feats["spatial"]), "network": d_ts}
    for m, cfg in METHODS.items():
        best = None
        for eps in EPS_GRID:
            if m == "network":
                neigh = [h[dists[m][i, h] <= eps] for i, h in enumerate(HOPS2)]
            else:
                neigh = [np.where((dists[m][i] <= eps) & (np.arange(n) != i))[0] for i in range(n)]
            lab = dbscan(neigh, cfg["min_pts"])
            k = len(set(lab[lab >= 0]))
            noise = float((lab == -1).mean())
            score = abs(k - 6) + 20 * max(0.0, noise - 0.12) + (5 if k < 2 else 0)
            if best is None or score < best[0]:
                best = (score, eps, lab)
        _, eps, lab = best
        lab = relabel(lab)
        with open(f"{OUT}/regions/1/labels/{m}/{month}.json", "w") as f:
            json.dump(lab.tolist(), f, separators=(",", ":"))
        runs.append({
            "month": month, "method": m, "eps": float(eps), **cfg,
            "n_clusters": int(len(set(lab[lab >= 0]))),
            "noise_ratio": round(float((lab == -1).mean()), 4),
            "silhouette": None if (s_ := silhouette(d_ts, lab)) is None else round(s_, 4),
            "davies_bouldin": None if (db := davies_bouldin(ts, lab)) is None else round(db, 4),
            "spatial_fragments": round(fragments(lab), 3),
            "ari_prev_month": None if prev[m] is None else round(ari(prev[m], lab), 4),
            "runtime_ms": int(rng.integers(350, 1200)),
        })
        prev[m] = lab
    print(month, flush=True)

with open(f"{OUT}/regions/1/cells.json", "w") as f:
    json.dump({
        "step": round(1 / 12, 6),
        "grid": {"rows": int(rows.max() + 1), "cols": int(cols.max() + 1)},
        "domain": {"t": [round(float(np.nanmin(t_all)), 2), round(float(np.nanmax(t_all)), 2)],
                   "s": [round(float(np.nanmin(s_all)), 2), round(float(np.nanmax(s_all)), 2)]},
        "months": months,
        "cells": [[i + 1, int(r), int(c), round(float(la), 4), round(float(lo), 4)]
                  for i, (r, c, la, lo) in enumerate(zip(rows, cols, cells.latitude, cells.longitude))],
    }, f, separators=(",", ":"))
with open(f"{OUT}/regions/1/runs.json", "w") as f:
    json.dump(runs, f, separators=(",", ":"))
print("cells", n, "months", len(months), "runs", len(runs))
