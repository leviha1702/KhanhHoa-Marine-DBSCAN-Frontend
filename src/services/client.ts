import axios, { AxiosError } from 'axios';
import type { ApiError } from './types';

/**
 * Điểm chuyển duy nhất giữa dữ liệu mẫu và API thật.
 * VITE_USE_MOCK=true (mặc định ở giai đoạn này): gọi bộ giả lập trong src/services/mock.
 * VITE_USE_MOCK=false: gọi API Laravel qua axios (cookie Sanctum, cùng origin).
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

const http = axios.create({ baseURL: BASE, withCredentials: true, withXSRFToken: true, headers: { Accept: 'application/json' } });

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export function apiError(status: number, message: string, errors?: Record<string, string[]>): ApiError {
  const e = new Error(message) as ApiError;
  e.status = status;
  e.errors = errors;
  return e;
}

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  if (USE_MOCK) {
    const { mockRequest } = await import('./mock/router');
    return mockRequest<T>(method, path, body);
  }
  try {
    const res = await http.request<T>({ method, url: path, data: body });
    return res.data;
  } catch (err) {
    const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
    throw apiError(ax.response?.status ?? 0, ax.response?.data?.message ?? 'Không kết nối được máy chủ.', ax.response?.data?.errors);
  }
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b),
  del: <T>(p: string) => request<T>('DELETE', p),
};
