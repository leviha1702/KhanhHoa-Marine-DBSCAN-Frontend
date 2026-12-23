import type { BatchStatus, Feedback, Method, Role, RunStatus } from '../services/types';

export const METHOD_LABEL: Record<Method, string> = {
  baseline: 'DBSCAN nền',
  spatial: 'DBSCAN có không gian',
  network: 'DBSCAN cải tiến',
  network_adaptive: 'DBSCAN cải tiến (ε thích nghi)',
};
export const METHOD_CODE: Record<Method, string> = { baseline: 'F4.3', spatial: 'F4.4', network: 'F4.5', network_adaptive: 'F4.5' };
export const MAIN_METHODS: Method[] = ['baseline', 'spatial', 'network'];
export const ROLE_LABEL: Record<Role, string> = { viewer: 'Người xem', researcher: 'Nhà nghiên cứu', admin: 'Quản trị viên' };

type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';
export const RUN_STATUS: Record<RunStatus, { label: string; tone: Tone }> = {
  queued: { label: 'Chờ hàng đợi', tone: 'warning' },
  running: { label: 'Đang chạy', tone: 'info' },
  done: { label: 'Hoàn thành', tone: 'success' },
  failed: { label: 'Lỗi', tone: 'danger' },
};
export const BATCH_STATUS: Record<BatchStatus, { label: string; tone: Tone }> = {
  queued: { label: 'Chờ hàng đợi', tone: 'warning' },
  running: { label: 'Đang chạy', tone: 'info' },
  done: { label: 'Hoàn thành', tone: 'success' },
  cancelled: { label: 'Đã hủy', tone: 'neutral' },
  failed: { label: 'Lỗi', tone: 'danger' },
};
export const FEEDBACK_STATUS: Record<Feedback['status'], { label: string; tone: Tone }> = {
  new: { label: 'Mới', tone: 'warning' },
  in_progress: { label: 'Đang xử lý', tone: 'info' },
  done: { label: 'Đã xử lý', tone: 'success' },
  rejected: { label: 'Từ chối', tone: 'neutral' },
};
export const FEEDBACK_TYPE: Record<Feedback['type'], string> = { bug: 'Báo lỗi', idea: 'Góp ý', question: 'Câu hỏi' };

const nf = (d: number) => new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmt = (v: number | null | undefined, digits = 2) => (v == null || Number.isNaN(v) ? '-' : nf(digits).format(v));
export const fmtInt = (v: number | null | undefined) => (v == null ? '-' : new Intl.NumberFormat('vi-VN').format(Math.round(v)));
export const fmtPct = (v: number | null | undefined, digits = 1) => (v == null ? '-' : `${nf(digits).format(v * 100)}%`);
export const fmtMs = (v: number | null | undefined) => (v == null ? '-' : v >= 1000 ? `${nf(1).format(v / 1000)} giây` : `${fmtInt(v)} ms`);
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : '-';
export const fmtMonth = (m: string) => { const [y, mo] = m.split('-'); return `${mo}/${y}`; };
/** Các tháng 'YYYY-MM' từ from tới to (gồm cả hai đầu). */
export function monthRange(from: string, to: string): string[] {
  const idx = (m: string) => { const [y, mo] = m.split('-').map(Number); return y * 12 + mo - 1; };
  const out: string[] = [];
  for (let i = idx(from); i <= idx(to); i++) out.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  return out;
}

export const ACTION_LABEL: Record<string, string> = {
  'auth.login': 'Đăng nhập', 'auth.logout': 'Đăng xuất', 'auth.change_password': 'Đổi mật khẩu',
  'auth.login_failed': 'Đăng nhập sai', 'auth.locked': 'Khóa tạm do đăng nhập sai', 'auth.token': 'Cấp token API',
  'dataset.import': 'Nhập dữ liệu', 'dataset.activate': 'Kích hoạt phiên bản dữ liệu', 'dataset.delete': 'Xóa phiên bản dữ liệu', 'dataset.update': 'Sửa phiên bản dữ liệu',
  'network.build': 'Dựng mạng lưới', 'region.create': 'Tạo vùng', 'region.update': 'Sửa vùng',
  'run.create': 'Tạo lần chạy', 'run.delete': 'Xóa lần chạy', 'run.publish': 'Công bố kết quả', 'run.unpublish': 'Hủy công bố',
  'batch.create': 'Tạo lô chạy', 'batch.cancel': 'Hủy lô chạy', 'report.create': 'Xuất báo cáo',
  'user.create': 'Tạo tài khoản', 'user.update': 'Sửa tài khoản', 'user.role': 'Đổi vai trò', 'user.lock': 'Khóa tài khoản', 'user.unlock': 'Mở khóa tài khoản', 'user.unlock_temp': 'Gỡ khóa tạm', 'user.reset_password': 'Đặt lại mật khẩu', 'user.delete': 'Xóa tài khoản', 'user.restore': 'Khôi phục tài khoản',
  'feedback.update': 'Xử lý phản hồi',
};
