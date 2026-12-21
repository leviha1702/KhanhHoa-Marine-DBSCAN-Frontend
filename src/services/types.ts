// Kiểu dữ liệu theo ERD (docs/03-san-pham/nghiep-vu-phan-cum-bien-khanh-hoa.md mục 11)
// và API (docs/02-ky-thuat/architecture.md §10).

/** viewer: Người xem có tài khoản, chỉ xem trang công khai (không có quyền nội bộ). */
export type Role = 'viewer' | 'researcher' | 'admin';
export type Method = 'baseline' | 'spatial' | 'network' | 'network_adaptive';
export type RunStatus = 'queued' | 'running' | 'done' | 'failed';
export type BatchStatus = 'queued' | 'running' | 'done' | 'cancelled' | 'failed';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
  locked_until: string | null;
  must_change_password?: boolean;
  created_at: string;
  /** Xóa mềm (F1.4): khác null là đã xóa, khôi phục được. */
  deleted_at?: string | null;
}
export interface Me extends User { must_change_password: boolean }

export interface Region {
  id: number;
  name: string;
  lat_min: number; lat_max: number; lon_min: number; lon_max: number;
  created_at: string;
  has_data: boolean;
  has_published: boolean;
  versions_count?: number;
  /** N11: vùng đã xóa mềm (chỉ có ở GET /regions?status=deleted). */
  deleted_at?: string | null;
}

export interface DatasetVersion {
  id: number;
  region_id: number;
  code: string;
  period_from: string;
  period_to: string;
  file_path: string;
  is_active: boolean;
  status: 'importing' | 'ready' | 'failed';
  row_count: number;
  import?: ImportReport | null;
  created_at: string;
}

/** Báo cáo nhập CSV (F2.3, F2.4): tóm tắt kiểm tra + số dòng ghi mới/cập nhật/giữ nguyên. */
export interface ImportReport {
  status?: string;
  mode?: 'skip' | 'overwrite';
  total_rows?: number;
  valid_rows?: number;
  skipped_rows?: number;
  skipped_by_reason?: Partial<Record<'format' | 'nan' | 'outside' | 'duplicate', number>>;
  warnings?: string[];
  cells?: number;
  months?: number;
  processed_rows?: number;
  inserted_rows?: number;
  updated_rows?: number;
  unchanged_rows?: number;
  observations_total?: number;
  cells_in_region?: number;
  duration_ms?: number;
  /** N9: mạng lưới mặc định tự dựng sau lần nhập đầu của vùng; null nếu vùng đã có mạng lưới. */
  auto_network_id?: number | null;
  message?: string;
}

/** Kết quả kiểm tra tệp trước khi nhập (POST /regions/{id}/dataset-versions/preview). */
export interface ImportPreview extends ImportReport {
  upload_id: string;
  file_name: string;
  size: number;
  header: string[];
  rows: { line: number; status: string; [k: string]: unknown }[];
  errors: { line: number; reason: string }[];
  period_from: string | null;
  period_to: string | null;
  existing_version: { id: number; code: string; row_count: number } | null;
  /** F2.2: có khi tệp tải lên là NetCDF (.nc), máy chủ đã chuyển sang CSV. */
  source?: { format: 'netcdf'; file_name: string; rows: number; months: number; cells: number; dropped: number; outside: number; step: number; depth: number | null;
    /** F2.2 tải trực tiếp: tệp .nc lấy từ Copernicus Marine. */
    origin?: 'copernicus'; dataset?: string; bytes?: number };
}

/** F2.2 tải trực tiếp: một lần tải Copernicus Marine (job hàng đợi maintenance), xong thì có bản xem trước để xác nhận nhập. */
export interface CopernicusDownload {
  id: string;
  region_id: number;
  month_from: string;
  month_to: string;
  dataset: string;
  status: 'queued' | 'downloading' | 'converting' | 'done' | 'failed';
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  /** credentials, network, request, convert, unknown */
  error_code: string | null;
  bytes?: number;
  preview: ImportPreview | null;
}

/** GET /regions/{id}/downloads */
export interface CopernicusDownloads {
  configured: boolean;
  dataset: string;
  first_month: string;
  max_months: number;
  items: CopernicusDownload[];
}

/** [id, row, col, lat, lon] */
export type CellTuple = [number, number, number, number, number];
export interface Grid {
  region_id: number;
  step: number;
  grid: { rows: number; cols: number };
  domain: { t: [number, number]; s: [number, number] };
  months: string[];
  cells: CellTuple[];
}
export interface MonthValues { t: number[]; s: number[]; u: number[]; v: number[] }

export interface GridNetwork {
  id: number;
  region_id: number;
  h: number;
  connectivity: 4 | 8;
  node_count: number;
  edge_count: number;
  status: 'building' | 'ready' | 'failed';
  degree_avg?: number | null;
  isolated_count?: number | null;
  dataset_version_id?: number | null;
  message?: string | null;
  created_at: string;
}

export interface NetworkEdges {
  network: GridNetwork;
  edges: [number, number][];
  distances?: number[];
  degree_avg: number;
  isolated_count?: number | null;
  weights?: number[];
  weight_params?: { month: string; alpha: number; beta: number; gamma: number };
}

export interface ClusteringRun {
  id: number;
  user_id: number;
  user_name: string;
  batch_id: number | null;
  dataset_version_id: number;
  region_id: number;
  network_id: number | null;
  method: Method;
  month: string;
  eps: number;
  min_pts: number;
  w_t: number; w_s: number; w_x: number;
  /** F4.5: ngưỡng đồng nhất cụm Δ (z); null = không dùng. */
  delta?: number | null;
  status: RunStatus;
  n_clusters: number | null;
  noise_ratio: number | null;
  silhouette: number | null;
  davies_bouldin: number | null;
  spatial_fragments: number | null;
  /** Độ lệch chuẩn trong cụm (z), thấp hơn = đồng nhất hơn. null với lần chạy trước 2026-12-14 hoặc không có cụm. */
  within_cluster_sd?: number | null;
  /** Số ô của cụm lớn nhất / tổng số ô (kể cả nhiễu). */
  largest_cluster_ratio?: number | null;
  ari_prev_month: number | null;
  runtime_ms: number | null;
  is_published: boolean;
  created_at: string;
  /** Cảnh báo (dưới 2 cụm) hoặc thông báo lỗi chung khi status = failed. */
  message?: string | null;
  /** POST /runs: true khi dùng lại lần chạy trùng tham số đã xong (10.2 #4). */
  reused?: boolean;
  algo_version?: string | null;
}

export interface ClusterSummary {
  label: number;
  size: number;
  area_km2: number;
  t_mean: number; t_min: number; t_max: number;
  s_mean: number; s_min: number; s_max: number;
}
export interface ClusterResult {
  run: ClusteringRun;
  labels: number[];
  clusters: ClusterSummary[];
}

/** Tham số chung của lô; eps_by_method (N8) = ε riêng từng thuật toán, null = mọi thuật toán dùng eps. */
export interface BatchParams { eps: number; min_pts: number; w_t: number; w_s: number; w_x: number; w_x_network?: number; delta?: number | null; eps_by_method?: Partial<Record<Method, number>> | null }

export interface RunBatch {
  id: number;
  user_id: number;
  total_runs: number;
  done_runs: number;
  failed_runs: number;
  reused_runs: number;
  status: BatchStatus;
  methods: Method[];
  month_from: string;
  month_to: string;
  created_at: string;
  region_id?: number | null;
  network_id?: number | null;
  params?: BatchParams | null;
}

export interface ConfigTemplate {
  id: number;
  user_id: number;
  name: string;
  method: Method;
  params: { eps: number; min_pts: number; w_t: number; w_s: number; w_x: number; network_id?: number | null; delta?: number | null };
  created_at: string;
  use_count: number;
}

export interface Notification {
  id: number;
  user_id: number;
  type: 'batch_done' | 'run_failed' | 'feedback_new' | 'feedback_handled';
  title: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface Feedback {
  id: number;
  user_id: number | null;
  user_name: string | null;
  /** Email liên hệ (người xem tự nhập, hoặc email tài khoản). */
  email?: string | null;
  handled_by: number | null;
  handled_by_name?: string | null;
  handled_at?: string | null;
  type: 'bug' | 'idea' | 'question';
  content: string;
  page: string | null;
  user_agent?: string | null;
  note?: string | null;
  in_roadmap?: boolean;
  /** Số ảnh đính kèm (0-3); ảnh tải qua feedbackImageUrl. */
  image_count?: number;
  image_path?: string | null;
  status: 'new' | 'in_progress' | 'done' | 'rejected';
  created_at: string;
}

/** N6 trạng thái một hàng đợi Redis. */
export interface QueueStat {
  name: string;
  pending: number;
  delayed: number;
  reserved: number;
  oldest_wait_s: number | null;
  recent: { count: number; avg_wait_s: number | null; p95_wait_s: number | null; max_wait_s: number | null; last_started_at: string | null };
}

export interface QueueSnapshot {
  queues: QueueStat[];
  failed: {
    total: number;
    by_queue: Record<string, number>;
    latest: {
      id: number; uuid: string; queue: string; job: string | null; error: string; failed_at: string;
      /** Diễn giải tiếng Việt: việc gì, cho đối tượng nào, vì sao lỗi, nên làm gì (error là dòng lỗi gốc). */
      job_label?: string; target?: string | null; reason?: string; hint?: string | null;
    }[];
  };
  checked_at: string;
}

export interface AuditLog {
  id: number;
  user_id: number;
  user_name: string;
  user_email?: string;
  action: string;
  target_type: string;
  target_id: number | null;
  created_at: string;
}

export interface ComparisonRow {
  method: Method;
  months: number;
  silhouette: number | null;
  davies_bouldin: number | null;
  noise_ratio: number | null;
  n_clusters: number | null;
  spatial_fragments: number | null;
  within_cluster_sd?: number | null;
  largest_cluster_ratio?: number | null;
  runtime_ms: number | null;
}
/** Lô làm tập so sánh (F5.2-F5.4): một cấu hình cho nhiều tháng × thuật toán. */
export interface ComparisonBatch {
  id: number;
  user_name: string | null;
  status: BatchStatus;
  methods: Method[];
  month_from: string | null;
  month_to: string | null;
  params: BatchParams | null;
  network_id: number | null;
  total_runs: number;
  done_runs: number;
  created_at: string;
}
export interface Comparison {
  rows: ComparisonRow[];
  series: { month: string; values: Partial<Record<Method, Partial<ClusteringRun> | undefined>> }[];
  batch?: ComparisonBatch | null;
}

export interface DataStats {
  month: string;
  valid_cells: number;
  t: { min: number; max: number; mean: number; std: number };
  s: { min: number; max: number; mean: number; std: number };
  u?: { min: number; max: number; mean: number; std: number };
  v?: { min: number; max: number; mean: number; std: number };
  months?: string[];
}

export interface Report {
  id: number;
  name: string;
  format: 'csv' | 'xlsx' | 'pdf';
  status: 'queued' | 'done' | 'failed';
  sections?: string[];
  from?: string;
  to?: string;
  batch_id?: number | null;
  size?: number | null;
  created_at: string;
}

export interface Page<T> { data: T[]; total: number; page: number; per_page: number }

/** data: thân response lỗi (ví dụ dependent_runs khi xóa phiên bản, F2.6). */
export interface ApiError extends Error { status: number; errors?: Record<string, string[]>; data?: Record<string, unknown> }
