import { beforeEach, describe, expect, it, vi } from 'vitest';

// A1 · Tầng 1-2 · F2.2: hợp đồng đường dẫn API tải Copernicus phía giao diện (api.ts, client.ts STAGE_APIS).
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));
vi.mock('../../src/services/client', async (orig) => ({ ...(await orig<typeof import('../../src/services/client')>()), api }));

const { dataApi } = await import('../../src/services/api');
const { isAvailable } = await import('../../src/services/client');

beforeEach(() => {
  api.get.mockResolvedValue({ configured: true, items: [] });
  api.post.mockResolvedValue({ id: 'a1-x', status: 'queued' });
});

describe('dataApi tải Copernicus (F2.2)', () => {
  it('download_guiPostDungDuongDanVaThan', async () => {
    await dataApi.download(7, { month_from: '2020-01', month_to: '2020-03' });
    expect(api.post).toHaveBeenCalledWith('/regions/7/downloads', { month_from: '2020-01', month_to: '2020-03' });
  });

  it('downloads_guiGetDanhSachCuaVung', async () => {
    await dataApi.downloads(7);
    expect(api.get).toHaveBeenCalledWith('/regions/7/downloads');
  });
});

describe('isAvailable cho API tải Copernicus ở chế độ API thật (F2.2)', () => {
  it.each([
    ['GET danh sách', 'GET', '/regions/12/downloads', true],
    ['GET một lần tải theo uuid', 'GET', '/regions/12/downloads/0b6f3c1e-8f2a-4c1d-9e7b-1a2b3c4d5e6f', true],
    ['GET id không phải uuid', 'GET', '/regions/12/downloads/abc', false],
    ['POST tạo lần tải', 'POST', '/regions/12/downloads', true],
    ['DELETE không có ở máy chủ', 'DELETE', '/regions/12/downloads', false],
  ] as const)('%s', (_n, method, path, expected) => {
    expect(isAvailable(method, path)).toBe(expected);
  });
});
