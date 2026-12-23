import { beforeEach, describe, expect, it, vi } from 'vitest';

// Chặn ở tầng axios: test hành vi của request() (501, 419, map lỗi), không gọi mạng.
const send = vi.fn();
const getCsrf = vi.fn();
vi.mock('axios', () => ({
  default: {
    create: () => ({ request: send }),
    get: (...a: unknown[]) => getCsrf(...a),
  },
}));

const { isAvailable, request, LATER_MESSAGE } = await import('../../src/services/client');

beforeEach(() => {
  send.mockReset();
  getCsrf.mockReset().mockResolvedValue({});
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

describe('isAvailable (STAGE_APIS Đợt 1)', () => {
  it.each([
    ['GET', '/public/regions/36/values?month=2024-12', true],
    ['GET', '/networks/23/edges', true],
    ['DELETE', '/dataset-versions/35', true],
    ['PATCH', '/users/7', true],
    ['DELETE', '/users/7', true],
    ['DELETE', '/regions/7', true],
    ['POST', '/runs', true],
    ['GET', '/runs/12/labels', true],
    ['POST', '/runs/12/metrics', false],
    ['POST', '/batches', true],
    ['GET', '/notifications/unread-count', true],
    ['POST', '/config-templates', true],
    ['GET', '/audit-logs', true],
    ['POST', '/feedbacks', true],
    ['PATCH', '/feedbacks/3', true],
    ['POST', '/regions/1/downloads', true],
    ['GET', '/regions/1/downloads/0b6f1c1e-7f0a-4c55-9d43-2a1f5e0c9a11', true],
  ] as const)('isAvailable_%s_%s', (method, path, expected) => {
    expect(isAvailable(method, path)).toBe(expected);
  });
});

describe('request', () => {
  it('request_apiDotSau_nem501KhongGoiMang', async () => {
    await expect(request('POST', '/runs/12/metrics')).rejects.toMatchObject({ status: 501, message: LATER_MESSAGE });
    expect(send).not.toHaveBeenCalled();
  });

  it('request_postChuaCoXsrf_layCookieTruoc', async () => {
    send.mockResolvedValue({ data: { ok: true } });
    await request('POST', '/auth/logout');
    expect(getCsrf).toHaveBeenCalledTimes(1);
  });

  it('request_getKhongLayCsrf', async () => {
    send.mockResolvedValue({ data: [] });
    await request('GET', '/public/regions');
    expect(getCsrf).not.toHaveBeenCalled();
  });

  it('request_419_layCsrfMoiVaGuiLaiMotLan', async () => {
    document.cookie = 'XSRF-TOKEN=abc';
    send.mockRejectedValueOnce({ response: { status: 419 } }).mockResolvedValueOnce({ data: { id: 1 } });
    await expect(request('PATCH', '/users/1', { name: 'A' })).resolves.toEqual({ id: 1 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(getCsrf).toHaveBeenCalledTimes(1);
  });

  it('request_422_giuThongBaoVaLoiTruong', async () => {
    send.mockRejectedValue({ response: { status: 422, data: { message: 'Dữ liệu không hợp lệ', errors: { name: ['Bắt buộc'] } } } });
    await expect(request('GET', '/regions')).rejects.toMatchObject({ status: 422, message: 'Dữ liệu không hợp lệ', errors: { name: ['Bắt buộc'] } });
  });

  it('request_matKetNoi_status0VaThongBaoTiengViet', async () => {
    send.mockRejectedValue(new Error('Network Error'));
    await expect(request('GET', '/regions')).rejects.toMatchObject({ status: 0, message: 'Không kết nối được máy chủ.' });
  });
});
