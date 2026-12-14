// Kho dữ liệu giả lập (lưu localStorage để thao tác của người thử còn sau khi tải lại trang).
import type {
  AuditLog, ClusteringRun, ConfigTemplate, DatasetVersion, Feedback, GridNetwork, Notification,
  Region, Report, RunBatch, User,
} from '../types';
import { loadBaseRuns } from './static-data';

export interface MockUser extends User { password: string; must_change_password: boolean }
export interface MockRun extends ClusteringRun { created_ts: number }
export interface MockBatch extends RunBatch { created_ts: number; params: { eps: number; min_pts: number; w_t: number; w_s: number; w_x: number }; notified: boolean; cancelled_at_done: number | null }

export interface MockDb {
  version: number;
  users: MockUser[];
  sessionUserId: number | null;
  loginFails: Record<string, number>;
  regions: Region[];
  datasetVersions: DatasetVersion[];
  networks: (GridNetwork & { created_ts: number })[];
  runs: MockRun[];
  batches: MockBatch[];
  templates: ConfigTemplate[];
  notifications: Notification[];
  feedbacks: Feedback[];
  auditLogs: AuditLog[];
  reports: (Report & { created_ts: number })[];
  seq: Record<string, number>;
}

const KEY = 'khdb-mock-db';
const VERSION = 4;
const T0 = '2026-12-01T08:00:00+07:00';
let db: MockDb | null = null;
let loading: Promise<MockDb> | null = null;

export const RESEARCHER_ID = 2;

async function seed(): Promise<MockDb> {
  const base = await loadBaseRuns();
  const runs: MockRun[] = base.map((r, i) => ({
    id: i + 1, user_id: RESEARCHER_ID, user_name: 'Nguyễn Minh An', batch_id: 1, dataset_version_id: 1, region_id: 1,
    network_id: r.method === 'network' ? 1 : null, method: r.method, month: r.month,
    eps: r.eps, min_pts: r.min_pts, w_t: r.w_t, w_s: r.w_s, w_x: r.w_x, status: 'done',
    n_clusters: r.n_clusters, noise_ratio: r.noise_ratio, silhouette: r.silhouette, davies_bouldin: r.davies_bouldin,
    spatial_fragments: r.spatial_fragments, ari_prev_month: r.ari_prev_month, runtime_ms: r.runtime_ms,
    is_published: r.month !== '2024-12', created_at: T0, created_ts: Date.parse(T0),
  }));
  const extra = (id: number, status: ClusteringRun['status'], month: string, method: ClusteringRun['method'], eps: number): MockRun => ({
    ...runs[0], id, batch_id: null, month, method, eps, min_pts: 6, status, is_published: false,
    network_id: method.startsWith('network') ? 1 : null,
    n_clusters: null, noise_ratio: null, silhouette: null, davies_bouldin: null, spatial_fragments: null, ari_prev_month: null, runtime_ms: null,
    created_at: '2026-12-03T14:20:00+07:00', created_ts: Date.parse('2026-12-03T14:20:00+07:00'),
  });
  runs.push(extra(181, 'failed', '2023-07', 'network', 0.02), extra(182, 'done', '2023-07', 'network_adaptive', 0.22));
  Object.assign(runs[181], { n_clusters: 6, noise_ratio: 0.08, silhouette: 0.071, davies_bouldin: 1.21, spatial_fragments: 1.0, runtime_ms: 812 });

  return {
    version: VERSION,
    users: [
      { id: 1, name: 'Trần Thu Hà', email: 'admin@khdb.test', password: 'Admin@123', role: 'admin', is_active: true, locked_until: null, must_change_password: false, created_at: '2026-11-25T09:00:00+07:00' },
      { id: 2, name: 'Nguyễn Minh An', email: 'researcher@khdb.test', password: 'Research@123', role: 'researcher', is_active: true, locked_until: null, must_change_password: false, created_at: '2026-11-25T09:05:00+07:00' },
      { id: 3, name: 'Lê Quốc Bảo', email: 'newuser@khdb.test', password: 'Temp@1234', role: 'researcher', is_active: true, locked_until: null, must_change_password: true, created_at: '2026-12-02T10:00:00+07:00' },
      { id: 4, name: 'Phạm Gia Khang', email: 'locked@khdb.test', password: 'Locked@123', role: 'researcher', is_active: false, locked_until: null, must_change_password: false, created_at: '2026-11-28T15:30:00+07:00' },
    ],
    sessionUserId: null,
    loginFails: {},
    regions: [
      { id: 1, name: 'Khánh Hòa', lat_min: 10.5, lat_max: 13.5, lon_min: 108.8333, lon_max: 111.5, created_at: '2026-11-26T08:00:00+07:00', has_data: true, has_published: true },
      { id: 2, name: 'Bà Rịa - Côn Đảo (vùng mẫu)', lat_min: 8.5, lat_max: 10.5, lon_min: 106.5, lon_max: 109.0, created_at: '2026-12-02T08:00:00+07:00', has_data: false, has_published: false },
    ],
    datasetVersions: [
      { id: 1, region_id: 1, code: 'GLORYS12V1-2020-2024', period_from: '2020-01', period_to: '2024-12', file_path: 'raw/khanh_hoa_2020_2024.csv', is_active: true, status: 'ready', row_count: 64560, created_at: '2026-11-28T10:00:00+07:00' },
      { id: 2, region_id: 1, code: 'GLORYS12V1-2020-thu', period_from: '2020-01', period_to: '2020-12', file_path: 'raw/khanh_hoa_2020.csv', is_active: false, status: 'ready', row_count: 12912, created_at: '2026-11-27T16:00:00+07:00' },
    ],
    networks: [
      { id: 1, region_id: 1, h: 2, connectivity: 4, node_count: 1076, edge_count: 2009, status: 'ready', created_at: '2026-11-29T09:00:00+07:00', created_ts: Date.parse('2026-11-29T09:00:00+07:00') },
    ],
    runs,
    batches: [
      { id: 1, user_id: RESEARCHER_ID, total_runs: 180, done_runs: 180, failed_runs: 0, reused_runs: 0, status: 'done', methods: ['baseline', 'spatial', 'network'], month_from: '2020-01', month_to: '2024-12', created_at: T0, created_ts: Date.parse(T0), params: { eps: 0.3, min_pts: 8, w_t: 1, w_s: 1, w_x: 0.5 }, notified: true, cancelled_at_done: null },
    ],
    templates: [
      { id: 1, user_id: RESEARCHER_ID, name: 'Cải tiến - mặc định', method: 'network', params: { eps: 0.25, min_pts: 5, w_t: 1, w_s: 1, w_x: 0, network_id: 1 }, created_at: '2026-12-01T09:00:00+07:00', use_count: 7 },
      { id: 2, user_id: RESEARCHER_ID, name: 'Có không gian - trọng số 0,5', method: 'spatial', params: { eps: 0.35, min_pts: 10, w_t: 1, w_s: 1, w_x: 0.5 }, created_at: '2026-12-01T09:10:00+07:00', use_count: 3 },
    ],
    notifications: [
      { id: 1, user_id: RESEARCHER_ID, type: 'batch_done', title: 'Lô #1 đã chạy xong: 180 thành công, 0 lỗi', link: '/app/lo', read_at: null, created_at: '2026-12-01T08:20:00+07:00' },
      { id: 2, user_id: RESEARCHER_ID, type: 'run_failed', title: 'Lần chạy #181 lỗi: không tìm thấy cụm nào', link: '/app/lan-chay/181', read_at: null, created_at: '2026-12-03T14:21:00+07:00' },
      { id: 3, user_id: 1, type: 'feedback_new', title: 'Phản hồi mới: Thanh trượt tháng khó kéo trên điện thoại', link: '/app/quan-tri/phan-hoi', read_at: null, created_at: '2026-12-03T20:15:00+07:00' },
    ],
    feedbacks: [
      { id: 1, user_id: null, user_name: null, handled_by: null, type: 'bug', content: 'Thanh trượt tháng khó kéo trên điện thoại, hay bị cuộn cả trang.', page: '/', image_path: null, status: 'new', created_at: '2026-12-03T20:15:00+07:00' },
      { id: 2, user_id: RESEARCHER_ID, user_name: 'Nguyễn Minh An', handled_by: 1, type: 'idea', content: 'Nên cho xuất bảng so sánh ra Excel theo từng mùa gió.', page: '/so-sanh', image_path: null, status: 'in_progress', created_at: '2026-12-02T11:00:00+07:00' },
      { id: 3, user_id: null, user_name: null, handled_by: 1, type: 'question', content: 'Tháng 12/2024 chưa có bản đồ cụm công khai.', page: '/', image_path: 'feedback/2026-12-01-anh-chup.png', status: 'done', created_at: '2026-12-01T19:40:00+07:00' },
    ],
    auditLogs: [
      { id: 1, user_id: 1, user_name: 'Trần Thu Hà', action: 'auth.login', target_type: 'user', target_id: 1, created_at: '2026-11-28T09:58:00+07:00' },
      { id: 2, user_id: 1, user_name: 'Trần Thu Hà', action: 'dataset.import', target_type: 'dataset_version', target_id: 1, created_at: '2026-11-28T10:00:00+07:00' },
      { id: 3, user_id: 1, user_name: 'Trần Thu Hà', action: 'network.build', target_type: 'grid_network', target_id: 1, created_at: '2026-11-29T09:00:00+07:00' },
      { id: 4, user_id: 2, user_name: 'Nguyễn Minh An', action: 'batch.create', target_type: 'run_batch', target_id: 1, created_at: T0 },
      { id: 5, user_id: 1, user_name: 'Trần Thu Hà', action: 'run.publish', target_type: 'clustering_run', target_id: 3, created_at: '2026-12-01T09:30:00+07:00' },
      { id: 6, user_id: 2, user_name: 'Nguyễn Minh An', action: 'run.create', target_type: 'clustering_run', target_id: 181, created_at: '2026-12-03T14:20:00+07:00' },
    ],
    reports: [
      { id: 1, name: 'Bảng chỉ số 2020-2024', format: 'xlsx', status: 'done', created_at: '2026-12-02T16:00:00+07:00', created_ts: Date.parse('2026-12-02T16:00:00+07:00') },
    ],
    seq: { runs: 182, batches: 1, templates: 2, notifications: 3, feedbacks: 3, auditLogs: 6, reports: 1, users: 4, regions: 2, datasetVersions: 2, networks: 1 },
  };
}

export async function getDb(): Promise<MockDb> {
  if (db) return db;
  if (!loading) {
    loading = (async () => {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as MockDb;
          if (parsed.version === VERSION) return parsed;
        } catch { /* dữ liệu hỏng: tạo lại */ }
      }
      const fresh = await seed();
      localStorage.setItem(KEY, JSON.stringify(fresh));
      return fresh;
    })();
  }
  db = await loading;
  return db;
}

export function save(): void {
  if (db) localStorage.setItem(KEY, JSON.stringify(db));
}

export function nextId(d: MockDb, key: keyof MockDb['seq']): number {
  d.seq[key] += 1;
  return d.seq[key];
}

export function resetMockDb(): void {
  localStorage.removeItem(KEY);
  db = null;
  loading = null;
}

export function audit(d: MockDb, userId: number, action: string, targetType: string, targetId: number | null): void {
  const u = d.users.find((x) => x.id === userId);
  d.auditLogs.unshift({ id: nextId(d, 'auditLogs'), user_id: userId, user_name: u?.name ?? '?', action, target_type: targetType, target_id: targetId, created_at: new Date().toISOString() });
}
