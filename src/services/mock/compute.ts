import type { CellTuple, ClusterSummary, DataStats, MonthValues } from '../types';

const KM_PER_DEG = 111.32;

export function clusterSummaries(cells: CellTuple[], step: number, values: MonthValues, labels: number[]): ClusterSummary[] {
  const groups = new Map<number, number[]>();
  labels.forEach((l, i) => {
    if (l < 0) return;
    if (!groups.has(l)) groups.set(l, []);
    groups.get(l)!.push(i);
  });
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([label, idx]) => {
    const t = idx.map((i) => values.t[i]);
    const s = idx.map((i) => values.s[i]);
    const area = idx.reduce((acc, i) => acc + (step * KM_PER_DEG) * (step * KM_PER_DEG * Math.cos((cells[i][3] * Math.PI) / 180)), 0);
    return {
      label, size: idx.length, area_km2: Math.round(area),
      t_mean: mean(t), t_min: Math.min(...t), t_max: Math.max(...t),
      s_mean: mean(s), s_min: Math.min(...s), s_max: Math.max(...s),
    };
  });
}

export function mean(a: number[]): number { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }
function std(a: number[]): number { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }

export function monthStats(month: string, values: MonthValues): DataStats {
  const pick = (a: number[]) => ({ min: Math.min(...a), max: Math.max(...a), mean: mean(a), std: std(a) });
  return { month, valid_cells: values.t.length, t: pick(values.t), s: pick(values.s) };
}

/** Đồ thị k-distance trên (T, S) đã z-score; ε gợi ý tại điểm gãy (khoảng cách lớn nhất tới đường nối hai đầu). */
export function kDistance(values: MonthValues, k: number): { distances: number[]; suggested_eps: number; suggested_min_pts: number } {
  const z = (a: number[]) => { const m = mean(a); const sd = std(a) || 1; return a.map((x) => (x - m) / sd); };
  const t = z(values.t), s = z(values.s);
  const n = t.length;
  const kd: number[] = new Array(n);
  const row = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) row[j] = Math.hypot(t[i] - t[j], s[i] - s[j]);
    const sorted = Array.from(row).sort((a, b) => a - b);
    kd[i] = sorted[Math.min(k, n - 1)];
  }
  kd.sort((a, b) => a - b);
  const x1 = 0, y1 = kd[0], x2 = n - 1, y2 = kd[n - 1];
  let best = 0, bestD = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.abs((y2 - y1) * i - (x2 - x1) * kd[i] + x2 * y1 - y2 * x1);
    if (d > bestD) { bestD = d; best = i; }
  }
  const sample = kd.filter((_, i) => i % 4 === 0 || i === n - 1);
  return { distances: sample.map((d) => Math.round(d * 1000) / 1000), suggested_eps: Math.round(kd[best] * 100) / 100, suggested_min_pts: 4 };
}
