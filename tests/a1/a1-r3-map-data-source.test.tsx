import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

// A1 vòng 3 · BUG-R2-26 (N-05): useGrid/useMonths/useValues gọi đúng nguồn theo người dùng
// (khách, người xem: /public/...; nhà nghiên cứu, quản trị: /regions/{id}/...) và tách cache theo nguồn.

const api = vi.hoisted(() => ({
  publicApi: { grid: vi.fn(), months: vi.fn(), values: vi.fn(), regions: vi.fn(), clusters: vi.fn(), cell: vi.fn() },
  workspaceDataApi: { grid: vi.fn(), months: vi.fn(), values: vi.fn(), cell: vi.fn() },
  runApi: {},
}));
vi.mock('../../src/services/api', () => api);
let me: { role: string; must_change_password: boolean } | null = null;
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: () => ({ me }) }));
const { useGrid, useMonths, useValues } = await import('../../src/features/map/useMapData');

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const src of [api.publicApi, api.workspaceDataApi]) {
    src.grid.mockResolvedValue({ cells: [] });
    src.months.mockResolvedValue({ months: ['2023-07'], published: {} });
    src.values.mockResolvedValue({ t: [], s: [], u: [], v: [] });
  }
});

it.each([
  ['khach', null, 'publicApi'],
  ['viewer', { role: 'viewer', must_change_password: false }, 'publicApi'],
  ['researcher_matKhauTam', { role: 'researcher', must_change_password: true }, 'publicApi'],
  ['researcher', { role: 'researcher', must_change_password: false }, 'workspaceDataApi'],
  ['admin', { role: 'admin', must_change_password: false }, 'workspaceDataApi'],
] as const)('useGridMonthsValues_%s_goiDungNguon', async (_n, who, used) => {
  me = who;
  const other = used === 'publicApi' ? 'workspaceDataApi' : 'publicApi';
  const g = renderHook(() => useGrid(36), { wrapper });
  const m = renderHook(() => useMonths(36), { wrapper });
  const v = renderHook(() => useValues(36, '2023-07'), { wrapper });
  await waitFor(() => expect(g.result.current.isSuccess && m.result.current.isSuccess && v.result.current.isSuccess).toBe(true));
  expect(api[used].grid).toHaveBeenCalledWith(36);
  expect(api[used].months).toHaveBeenCalledWith(36);
  expect(api[used].values).toHaveBeenCalledWith(36, '2023-07');
  expect(api[other].grid).not.toHaveBeenCalled();
  expect(api[other].values).not.toHaveBeenCalled();
});

it('khoaCache_tachTheoNguon_doiNguoiDungKhongDungLaiDuLieuCongKhai', async () => {
  me = null;
  const a = renderHook(() => useGrid(5), { wrapper });
  await waitFor(() => expect(a.result.current.isSuccess).toBe(true));
  me = { role: 'researcher', must_change_password: false };
  const b = renderHook(() => useGrid(5), { wrapper });
  await waitFor(() => expect(b.result.current.isSuccess).toBe(true));
  expect(api.workspaceDataApi.grid).toHaveBeenCalledTimes(1);
  const keys = qc.getQueryCache().getAll().map((q) => JSON.stringify(q.queryKey));
  expect(keys).toEqual(expect.arrayContaining(['["public","grid",5,"pub"]', '["public","grid",5,"ws"]']));
});

it('khongCoVung_khongGoiApi', async () => {
  me = { role: 'admin', must_change_password: false };
  renderHook(() => useGrid(null), { wrapper });
  renderHook(() => useValues(1, null), { wrapper });
  await new Promise((r) => setTimeout(r, 20));
  expect(api.workspaceDataApi.grid).not.toHaveBeenCalled();
  expect(api.workspaceDataApi.values).not.toHaveBeenCalled();
});
