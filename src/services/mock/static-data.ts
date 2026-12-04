// Đọc tệp dữ liệu mẫu tĩnh trong public/mock (sinh bởi scripts/generate-mock-data.py từ CSV GLORYS12V1 thật).
import type { Grid, Method, MonthValues } from '../types';

export interface BaseRun {
  month: string; method: 'baseline' | 'spatial' | 'network';
  eps: number; min_pts: number; w_t: number; w_s: number; w_x: number;
  n_clusters: number; noise_ratio: number; silhouette: number | null; davies_bouldin: number | null;
  spatial_fragments: number; ari_prev_month: number | null; runtime_ms: number;
}

const cache = new Map<string, Promise<unknown>>();
function load<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(`/mock/${path}`).then((r) => {
      if (!r.ok) throw new Error(`Không đọc được dữ liệu mẫu ${path}`);
      return r.json();
    }));
  }
  return cache.get(path) as Promise<T>;
}

export const loadGrid = () => load<Omit<Grid, 'region_id'>>('regions/1/cells.json');
export const loadValues = (month: string) => load<MonthValues>(`regions/1/values/${month}.json`);
export const loadBaseRuns = () => load<BaseRun[]>('regions/1/runs.json');
export const loadLabels = (method: Method, month: string) =>
  load<number[]>(`regions/1/labels/${method === 'network_adaptive' ? 'network' : method}/${month}.json`);
