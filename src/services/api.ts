// Hàm gọi API theo docs/02-ky-thuat/architecture.md §10. Đổi sang API thật: đặt VITE_USE_MOCK=false (xem client.ts).
import { api } from './client';
import type {
  AuditLog, ClusterResult, ClusteringRun, Comparison, ComparisonBatch, ConfigTemplate, DatasetVersion, DataStats, Feedback, Grid,
  CopernicusDownload, CopernicusDownloads, GridNetwork, ImportPreview, Me, Method, MonthValues, NetworkEdges, Notification, Page, QueueSnapshot, Region, Report, RunBatch, User,
} from './types';

const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
  const s = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') s.set(k, String(v)); });
  const str = s.toString();
  return str ? `?${str}` : '';
};

export interface CellDetail { id: number; row: number; col: number; lat: number; lon: number; month: string; t: number; s: number; u: number; v: number; speed: number; labels: Partial<Record<Method, number | null>> }
export interface Observation { cell_id: number; row: number; col: number; lat: number; lon: number; t: number; s: number; u: number | null; v: number | null }
/** template_id: lần chạy dùng mẫu cấu hình (F4.9) để đếm số lần dùng; lần chạy vẫn lưu bản sao tham số. */
/** Δ mặc định cho DBSCAN cải tiến (F4.5): thử trên dữ liệu Khánh Hòa 2020-2024, cụm lớn nhất giảm từ ~100% xuống 13-45% số ô. */
export const DEFAULT_DELTA = 0.4;
export interface RunInput { dataset_version_id: number; method: Method; month: string; eps: number; min_pts: number; w_t: number; w_s: number; w_x: number; network_id?: number | null; template_id?: number | null; delta?: number | null }

export const authApi = {
  login: (email: string, password: string) => api.post<Me>('/auth/login', { email, password }),
  logout: () => api.post<{ ok: true }>('/auth/logout'),
  me: () => api.get<Me>('/auth/me'),
  /** Công khai, luôn 200: dùng khi khởi động để khách không sinh lỗi 401 trên Console. */
  session: () => api.get<{ authenticated: boolean; user: Me | null }>('/auth/session'),
  /** relogin=true: máy chủ đã đăng xuất mọi phiên, phải đăng nhập lại bằng mật khẩu mới. */
  changePassword: (current_password: string, password: string, password_confirmation: string) =>
    api.post<{ ok: true; relogin?: boolean }>('/auth/change-password', { current_password, password, password_confirmation }),
};

/** BUG-R2-26 (N-05): dữ liệu gốc đọc trong khu làm việc (nhà nghiên cứu, quản trị), kể cả vùng chưa công bố. */
export const workspaceDataApi = {
  grid: (regionId: number) => api.get<Grid>(`/regions/${regionId}/grid`),
  months: (regionId: number) => api.get<{ months: string[]; published: Partial<Record<Method, string[]>> }>(`/regions/${regionId}/months`),
  values: (regionId: number, month: string) => api.get<MonthValues>(`/regions/${regionId}/values${qs({ month })}`),
  cell: (regionId: number, cellId: number, month: string) => api.get<CellDetail>(`/regions/${regionId}/cells/${cellId}${qs({ month })}`),
};

export const publicApi = {
  regions: () => api.get<Region[]>('/public/regions'),
  grid: (regionId: number) => api.get<Grid>(`/public/regions/${regionId}/grid`),
  months: (regionId: number) => api.get<{ months: string[]; published: Partial<Record<Method, string[]>> }>(`/public/regions/${regionId}/months`),
  values: (regionId: number, month: string) => api.get<MonthValues>(`/public/regions/${regionId}/values${qs({ month })}`),
  clusters: (regionId: number, month: string, method: Method) => api.get<ClusterResult>(`/public/regions/${regionId}/clusters${qs({ month, method })}`),
  cell: (regionId: number, cellId: number, month: string) => api.get<CellDetail>(`/public/regions/${regionId}/cells/${cellId}${qs({ month })}`),
  comparison: (regionId: number, from: string, to: string) => api.get<Comparison>(`/public/regions/${regionId}/comparison${qs({ from, to })}`),
  /** F1.8: multipart, tối đa 3 ảnh; không cần đăng nhập. */
  sendFeedback: (b: { type: Feedback['type']; content: string; page: string; email?: string; images: File[] }) => {
    const f = new FormData();
    f.append('type', b.type);
    f.append('content', b.content);
    f.append('page', b.page);
    if (b.email) f.append('email', b.email);
    b.images.forEach((img) => f.append('images[]', img));
    return api.post<{ id: number; status: Feedback['status'] }>('/feedbacks', f);
  },
};

export const dataApi = {
  regions: () => api.get<Region[]>('/regions'),
  deletedRegions: () => api.get<Region[]>('/regions?status=deleted'),
  deleteRegion: (id: number, name: string) => api.del<null>(`/regions/${id}`, { name }),
  restoreRegion: (id: number) => api.post<Region>(`/regions/${id}/restore`),
  createRegion: (b: Partial<Region>) => api.post<Region>('/regions', b),
  updateRegion: (id: number, b: Partial<Region>) => api.patch<Region>(`/regions/${id}`, b),
  versions: (regionId: number) => api.get<DatasetVersion[]>(`/regions/${regionId}/dataset-versions`),
  /** Bước 1 của F2.3: tải tệp lên MinIO, kiểm cột và từng dòng, trả 20 dòng đầu + thống kê bỏ qua. */
  preview: (regionId: number, file: File) => { const f = new FormData(); f.append('file', file); return api.post<ImportPreview>(`/regions/${regionId}/dataset-versions/preview`, f); },
  /** Bước 2: xác nhận nhập (job hàng đợi, 202). on_duplicate: skip giữ số đo cũ, overwrite ghi đè. */
  importVersion: (regionId: number, b: { upload_id: string; code?: string; on_duplicate: 'skip' | 'overwrite' }) => api.post<DatasetVersion>(`/regions/${regionId}/dataset-versions`, b),
  /** F2.2 tải trực tiếp từ Copernicus Marine: 202 rồi theo dõi trạng thái qua downloads(). */
  download: (regionId: number, b: { month_from: string; month_to: string }) => api.post<CopernicusDownload>(`/regions/${regionId}/downloads`, b),
  downloads: (regionId: number) => api.get<CopernicusDownloads>(`/regions/${regionId}/downloads`),
  activateVersion: (id: number) => api.patch<DatasetVersion>(`/dataset-versions/${id}`, { is_active: true }),
  /** confirm: xóa cả lần chạy phụ thuộc (F2.6); không xác nhận mà có lần chạy → 409 kèm dependent_runs. */
  deleteVersion: (id: number, confirm = false) => api.del<{ ok: true; deleted_observations?: number; deleted_runs?: number }>(`/dataset-versions/${id}${confirm ? '?confirm=1' : ''}`),
  stats: (versionId: number, month: string) => api.get<DataStats>(`/dataset-versions/${versionId}/stats${qs({ month })}`),
  observations: (versionId: number, month: string, page: number, per_page = 20) => api.get<Page<Observation>>(`/dataset-versions/${versionId}/observations${qs({ month, page, per_page })}`),
  /** F4.2: theo đúng thước đo của thuật toán và trọng số đang chọn ở F4.1. */
  kDistance: (versionId: number, month: string, k: number, m?: { method: Method; w_t: number; w_s: number; w_x: number; network_id?: number | null }) =>
    api.get<{ distances: number[]; suggested_eps: number; suggested_min_pts: number; points?: number }>(`/dataset-versions/${versionId}/k-distance${qs({ month, k, ...m })}`),
  networks: (regionId: number) => api.get<GridNetwork[]>(`/regions/${regionId}/networks`),
  buildNetwork: (regionId: number, b: { connectivity: 4 | 8; h: number }) => api.post<GridNetwork>(`/regions/${regionId}/networks`, b),
  deleteNetwork: (id: number) => api.del<{ ok: true }>(`/networks/${id}`),
  edges: (networkId: number, w?: { month: string; alpha: number; beta: number; gamma: number }) => api.get<NetworkEdges>(`/networks/${networkId}/edges${qs({ ...w })}`),
};

export const runApi = {
  list: (f: { region_id?: number | null; method?: string; month?: string; status?: string; mine?: boolean; published?: '0' | '1'; page?: number; per_page?: number }) =>
    api.get<Page<ClusteringRun>>(`/runs${qs({ ...f, mine: f.mine ? 1 : undefined })}`),
  get: (id: number) => api.get<ClusteringRun>(`/runs/${id}`),
  labels: (id: number) => api.get<ClusterResult>(`/runs/${id}/labels`),
  create: (b: RunInput) => api.post<ClusteringRun>('/runs', b),
  remove: (id: number) => api.del<{ ok: true }>(`/runs/${id}`),
  recompute: (id: number) => api.post<ClusteringRun>(`/runs/${id}/metrics`),
  publish: (id: number, confirm = false) => api.post<ClusteringRun>(`/runs/${id}/publish`, { confirm }),
  unpublish: (id: number) => api.del<ClusteringRun>(`/runs/${id}/publish`),
};

export const batchApi = {
  list: (page = 1) => api.get<Page<RunBatch>>(`/batches${qs({ page })}`),
  get: (id: number) => api.get<RunBatch>(`/batches/${id}`),
  /** w_x: trọng số tọa độ cho DBSCAN có không gian; w_x_network: trọng số khoảng cách cho DBSCAN cải tiến (mặc định 0). */
  create: (b: { dataset_version_id: number; methods: Method[]; month_from: string; month_to: string; eps: number; min_pts: number; w_t: number; w_s: number; w_x: number; w_x_network?: number; network_id?: number | null; delta?: number | null; eps_by_method?: Partial<Record<Method, number>> | null }) => api.post<RunBatch>('/batches', b),
  cancel: (id: number) => api.post<RunBatch>(`/batches/${id}/cancel`),
  /** Lần chạy được lô khác dùng lại thì giữ (kept_runs), còn lại xóa theo lô. */
  remove: (id: number) => api.del<{ deleted_runs: number; kept_runs: number }>(`/batches/${id}`),
};

export const templateApi = {
  list: () => api.get<ConfigTemplate[]>('/config-templates'),
  create: (b: Pick<ConfigTemplate, 'name' | 'method' | 'params'>) => api.post<ConfigTemplate>('/config-templates', b),
  update: (id: number, b: Partial<ConfigTemplate>) => api.patch<ConfigTemplate>(`/config-templates/${id}`, b),
  remove: (id: number) => api.del<{ ok: true }>(`/config-templates/${id}`),
};

export const evalApi = {
  /** batchId: lô làm tập so sánh; bỏ trống = lô xong gần nhất của phiên bản dữ liệu. */
  comparison: (datasetVersion: number, from: string, to: string, batchId?: number | null) => api.get<Comparison>(`/comparison${qs({ dataset_version: datasetVersion, from, to, batch_id: batchId })}`),
  comparisonBatches: (datasetVersion: number) => api.get<ComparisonBatch[]>(`/comparison/batches${qs({ dataset_version: datasetVersion })}`),
  stability: (datasetVersion: number, method: Method, from: string, to: string, batchId?: number | null) => api.get<{ month: string; ari: number | null; run_id: number }[]>(`/stability${qs({ dataset_version: datasetVersion, method, from, to, batch_id: batchId })}`),
  reports: (page = 1) => api.get<Page<Report>>(`/reports${qs({ page })}`),
  createReport: (b: { region_id: number; name: string; format: Report['format']; sections: string[]; from: string; to: string; batch_id: number | null }) => api.post<Report>('/reports', b),
  deleteReport: (id: number) => api.del<{ ok: true }>(`/reports/${id}`),
  downloadReport: (id: number) => api.get<{ filename: string; mime: string; encoding?: 'base64'; content: string }>(`/reports/${id}/download`),
};

export const adminApi = {
  users: (search: string, page: number, status?: 'deleted') => api.get<Page<User>>(`/users${qs({ search, page, status })}`),
  userOptions: () => api.get<Page<User>>('/users?per_page=100'),
  createUser: (b: { name: string; email: string; role: User['role']; password?: string }) => api.post<{ user: User; temporary_password: string }>('/users', b),
  updateUser: (id: number, b: Partial<User> & { unlock?: boolean }) => api.patch<User>(`/users/${id}`, b),
  deleteUser: (id: number) => api.del<null>(`/users/${id}`),
  restoreUser: (id: number) => api.post<User>(`/users/${id}/restore`),
  resetPassword: (id: number) => api.post<{ temporary_password: string }>(`/users/${id}/reset-password`),
  auditLogs: (f: { action: string; user_id: string; from: string; to: string }, page: number) => api.get<Page<AuditLog>>(`/audit-logs${qs({ ...f, page })}`),
  feedbacks: (f: { type: string; status: string; from: string; to: string }, page: number) => api.get<Page<Feedback>>(`/feedbacks${qs({ ...f, page })}`),
  updateFeedback: (id: number, b: Partial<Pick<Feedback, 'type' | 'status' | 'note' | 'in_roadmap'>>) => api.patch<Feedback>(`/feedbacks/${id}`, b),
  deleteFeedback: (id: number) => api.del<{ ok: true }>(`/feedbacks/${id}`),
  /** N6 trạng thái hàng đợi, job lỗi. */
  queues: () => api.get<QueueSnapshot>('/queues'),
  /** Ảnh thứ n (1-3), cùng origin nên gửi kèm cookie phiên quản trị. */
  feedbackImageUrl: (id: number, n: number) => `${import.meta.env.VITE_API_BASE_URL ?? '/api/v1'}/feedbacks/${id}/images/${n}`,
};

export const notificationApi = {
  list: (page = 1) => api.get<Page<Notification>>(`/notifications${qs({ page })}`),
  unreadCount: () => api.get<{ count: number }>('/notifications/unread-count'),
  read: (id: number) => api.post<Notification>(`/notifications/${id}/read`),
  readAll: () => api.post<{ ok: true }>('/notifications/read-all'),
  remove: (id: number) => api.del<{ ok: true }>(`/notifications/${id}`),
  removeRead: () => api.del<{ deleted: number }>('/notifications'),
};
