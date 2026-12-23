import { beforeEach, expect, it, vi } from 'vitest';

// A1 vòng 3 · BUG-R2-26: workspaceDataApi gọi đúng đường /regions/{id}/... (route workspace.* của Backend), có tham số tháng.
const get = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/client', async (orig) => ({ ...(await orig<typeof import('../../src/services/client')>()), api: { get, post: vi.fn(), patch: vi.fn(), del: vi.fn() } }));
const { workspaceDataApi, publicApi } = await import('../../src/services/api');

beforeEach(() => get.mockReset().mockResolvedValue({}));

it('workspaceDataApi_duongDan', async () => {
  await workspaceDataApi.grid(36);
  await workspaceDataApi.months(36);
  await workspaceDataApi.values(36, '2023-07');
  await workspaceDataApi.cell(36, 512, '2023-07');
  expect(get.mock.calls.map((c) => c[0])).toEqual([
    '/regions/36/grid', '/regions/36/months', '/regions/36/values?month=2023-07', '/regions/36/cells/512?month=2023-07',
  ]);
});

it('publicApi_vanDungDuongCongKhai', async () => {
  await publicApi.grid(36);
  await publicApi.values(36, '2023-07');
  expect(get.mock.calls.map((c) => c[0])).toEqual(['/public/regions/36/grid', '/public/regions/36/values?month=2023-07']);
});
