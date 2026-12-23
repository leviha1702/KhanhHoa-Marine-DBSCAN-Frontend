import axios, { AxiosError } from 'axios';
import type { ApiError } from './types';

/**
 * Điểm chuyển duy nhất giữa dữ liệu mẫu và API thật.
 * VITE_USE_MOCK=true (mặc định khi chạy riêng frontend): gọi bộ giả lập trong src/services/mock.
 * VITE_USE_MOCK=false: gọi API Laravel qua axios (cookie Sanctum, cùng origin qua proxy Vite).
 * Ở chế độ API thật, chỉ các API đã có ở backend (STAGE_APIS) được gọi; phần còn lại trả lỗi 501
 * "thuộc đợt sau" ngay ở trình duyệt để giao diện ghi rõ chức năng chưa hoàn thành.
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

const http = axios.create({ baseURL: BASE, withCredentials: true, withXSRFToken: true, headers: { Accept: 'application/json' } });

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** API backend đã có: Đợt 1 (F1.1-F1.5, F2.1, F2.3-F2.6, F3.1-F3.4, F6.1-F6.2), Đ5 (F4.1, F4.3-F4.5, F4.7, F5.1), Đ6 (F4.6, F1.10), Đ7 (F5.2-F5.4), Đ8 (F4.8, F6.3-F6.5, F6.7), Đ9 (F4.2, F4.9), Đ10 (F1.6, F1.7, F5.5), Đ11 (F1.8, F1.9), Đ13 (N6), N11-N12 (xóa). */
const STAGE_APIS: [Method, RegExp][] = [
  ['POST', /^\/auth\/(login|logout|change-password)$/],
  ['GET', /^\/auth\/(me|session)$/],
  ['GET', /^\/users$/], ['POST', /^\/users$/], ['GET', /^\/users\/\d+$/], ['PATCH', /^\/users\/\d+$/], ['DELETE', /^\/users\/\d+$/], ['POST', /^\/users\/\d+\/restore$/],
  ['GET', /^\/regions$/], ['POST', /^\/regions$/], ['GET', /^\/regions\/\d+$/], ['PATCH', /^\/regions\/\d+$/], ['DELETE', /^\/regions\/\d+$/], ['POST', /^\/regions\/\d+\/restore$/],
  ['GET', /^\/regions\/\d+\/dataset-versions$/], ['POST', /^\/regions\/\d+\/dataset-versions(\/preview)?$/],
  ['GET', /^\/regions\/\d+\/downloads(\/[0-9a-f-]{36})?$/], ['POST', /^\/regions\/\d+\/downloads$/],
  ['GET', /^\/dataset-versions\/\d+(\/stats|\/observations)?$/], ['PATCH', /^\/dataset-versions\/\d+$/], ['DELETE', /^\/dataset-versions\/\d+$/],
  ['GET', /^\/regions\/\d+\/networks$/], ['POST', /^\/regions\/\d+\/networks$/], ['GET', /^\/networks\/\d+(\/edges)?$/], ['DELETE', /^\/networks\/\d+$/],
  ['GET', /^\/public\/regions$/], ['GET', /^\/public\/regions\/\d+\/(grid|months|values)$/],
  ['GET', /^\/regions\/\d+\/(grid|months|values|cells\/\d+)$/], // BUG-R2-26: dữ liệu gốc trong khu làm việc
  ['GET', /^\/runs$/], ['POST', /^\/runs$/], ['GET', /^\/runs\/\d+(\/labels)?$/], ['DELETE', /^\/runs\/\d+$/],
  ['GET', /^\/batches(\/\d+)?$/], ['POST', /^\/batches$/], ['POST', /^\/batches\/\d+\/cancel$/], ['DELETE', /^\/batches\/\d+$/],
  ['GET', /^\/notifications(\/unread-count)?$/], ['POST', /^\/notifications\/(read-all|\d+\/read)$/], ['DELETE', /^\/notifications(\/\d+)?$/],
  ['GET', /^\/comparison(\/batches)?$/], ['GET', /^\/stability$/], ['GET', /^\/public\/regions\/\d+\/comparison$/],
  ['POST', /^\/runs\/\d+\/publish$/], ['DELETE', /^\/runs\/\d+\/publish$/],
  ['GET', /^\/public\/regions\/\d+\/(clusters|cells\/\d+)$/],
  ['GET', /^\/dataset-versions\/\d+\/k-distance$/],
  ['GET', /^\/config-templates$/], ['POST', /^\/config-templates$/], ['PATCH', /^\/config-templates\/\d+$/], ['DELETE', /^\/config-templates\/\d+$/],
  ['GET', /^\/audit-logs$/], ['POST', /^\/users\/\d+\/reset-password$/],
  ['GET', /^\/reports$/], ['POST', /^\/reports$/], ['GET', /^\/reports\/\d+\/download$/], ['DELETE', /^\/reports\/\d+$/],
  ['POST', /^\/feedbacks$/], ['GET', /^\/feedbacks$/], ['PATCH', /^\/feedbacks\/\d+$/], ['DELETE', /^\/feedbacks\/\d+$/],
  ['GET', /^\/queues$/],
];

/** API này đã có ở backend chưa (luôn có ở chế độ dữ liệu mẫu). */
export function isAvailable(method: Method, path: string): boolean {
  if (USE_MOCK) return true;
  const p = path.split('?')[0];
  return STAGE_APIS.some(([m, re]) => m === method && re.test(p));
}

export const LATER_MESSAGE = 'Chức năng này thuộc đợt phát triển sau, chưa có API thật ở Đợt 1.';

export function apiError(status: number, message: string, errors?: Record<string, string[]>, data?: Record<string, unknown>): ApiError {
  const e = new Error(message) as ApiError;
  e.status = status;
  e.errors = errors;
  e.data = data;
  return e;
}

const hasXsrf = () => document.cookie.split('; ').some((c) => c.startsWith('XSRF-TOKEN='));
const csrf = () => axios.get('/sanctum/csrf-cookie', { withCredentials: true });

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  if (USE_MOCK) {
    const { mockRequest } = await import('./mock/router');
    return mockRequest<T>(method, path, body);
  }
  if (!isAvailable(method, path)) throw apiError(501, LATER_MESSAGE);
  const send = () => http.request<T>({ method, url: path, data: body });
  try {
    if (method !== 'GET' && !hasXsrf()) await csrf();
    try {
      return (await send()).data;
    } catch (err) {
      // 419: phiên CSRF hết hạn (ví dụ sau khi đăng xuất). Lấy cookie mới rồi gửi lại một lần.
      if ((err as AxiosError).response?.status !== 419) throw err;
      await csrf();
      return (await send()).data;
    }
  } catch (err) {
    const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
    throw apiError(ax.response?.status ?? 0, ax.response?.data?.message ?? 'Không kết nối được máy chủ.', ax.response?.data?.errors, ax.response?.data);
  }
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  del: <T>(p: string, b?: unknown) => request<T>('DELETE', p, b),
};
