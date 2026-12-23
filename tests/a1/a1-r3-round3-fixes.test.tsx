import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Tầng 1 (component) · sửa lỗi kiểm thử 7 tầng vòng 3 và hai bản sửa vòng 2 chưa có unit test
// (docs/02-ky-thuat/2026-12-21-kiem-thu-7-tang-vong-3.md).
const api = vi.hoisted(() => ({
  dataApi: {
    regions: vi.fn(), versions: vi.fn(), downloads: vi.fn(), download: vi.fn(), preview: vi.fn(), importVersion: vi.fn(),
    activateVersion: vi.fn(), deleteVersion: vi.fn(), createRegion: vi.fn(), updateRegion: vi.fn(),
  },
  notificationApi: { list: vi.fn(), read: vi.fn(), readAll: vi.fn(), remove: vi.fn(), removeRead: vi.fn() },
  adminApi: { userOptions: vi.fn(), auditLogs: vi.fn() },
}));
vi.mock('../../src/services/api', () => api);
vi.mock('../../src/features/map/BBoxPreview', () => ({ default: () => null })); // Leaflet không chạy trong jsdom
const auth = vi.hoisted(() => ({ me: null as null | { role: string; must_change_password: boolean } }));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: () => ({ me: auth.me }), homeFor: () => '/app' }));
vi.mock('../../src/features/notifications/NotificationBell', () => ({ NotificationBell: () => <span>chuông thông báo</span> }));
vi.mock('../../src/layouts/UserMenu', () => ({ UserMenu: () => null }));
vi.mock('../../src/features/feedback/FeedbackDialog', () => ({ FeedbackDialog: () => null }));

const { ToastProvider } = await import('../../src/components/Toast');
const { RegionProvider } = await import('../../src/store/RegionContext');
const { default: RegionsPage } = await import('../../src/pages/admin/RegionsPage');
const { default: NotificationsPage } = await import('../../src/pages/app/NotificationsPage');
const { default: AuditLogPage } = await import('../../src/pages/admin/AuditLogPage');
const { PublicLayout } = await import('../../src/layouts/PublicLayout');

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><ToastProvider><MemoryRouter><RegionProvider>{ui}</RegionProvider></MemoryRouter></ToastProvider></QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  api.dataApi.regions.mockResolvedValue([]);
  api.dataApi.versions.mockResolvedValue([]);
  api.dataApi.downloads.mockResolvedValue({ configured: false, dataset: '', first_month: '1993-01', max_months: 120, items: [] });
});

async function openRegionForm(box: [string, string, string, string]) {
  wrap(<RegionsPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Khai báo vùng' }));
  const dlg = await screen.findByRole('dialog', { name: 'Khai báo vùng nghiên cứu' });
  const d = within(dlg);
  await userEvent.type(d.getByLabelText(/Tên vùng/), 'a1-r3-vung');
  const coords = d.getByRole('group', { name: /Tọa độ khung vùng/ });
  const labels = ['Vĩ độ min (°N)', 'Vĩ độ max (°N)', 'Kinh độ min (°E)', 'Kinh độ max (°E)'];
  for (const [i, l] of labels.entries()) {
    const input = within(coords).getByLabelText(l);
    await userEvent.clear(input);
    await userEvent.type(input, box[i]);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận và lưu' }));
  return d;
}

describe('BUG-R3-11 (A2-4): khai báo vùng kiểm tỷ lệ biển lúc bấm lưu, chờ mặt nạ đất liền', () => {
  it('khungTrenDatLien_bamLuuNgay_baoLoiKhongGuiApi', async () => {
    const d = await openRegionForm(['12.5', '13', '107.9167', '108.4167']);
    expect(await d.findByText(/Khung chủ yếu là đất liền/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(api.dataApi.createRegion).not.toHaveBeenCalled();
  });

  it('khungNgoaiKhoi_bamLuu_guiApiTaoVung', async () => {
    api.dataApi.createRegion.mockResolvedValue({ id: 99 });
    await openRegionForm(['10.5', '13.5', '108.8333', '111.5']);
    await vi.waitFor(() => expect(api.dataApi.createRegion).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(api.dataApi.createRegion.mock.calls[0][0]).toMatchObject({ name: 'a1-r3-vung', lat_min: 10.5, lon_max: 111.5 });
  });
});

describe('BUG-R3-03 (A3-1): trang Thông báo', () => {
  it('dongThongBao_xuongDong_tieuDeCoTheCo', async () => {
    api.notificationApi.list.mockResolvedValue({ data: [
      { id: 1, type: 'batch_done', title: 'Lô #12 đã chạy xong: 6 thành công, 0 lỗi', link: '/app/so-sanh', read_at: null, created_at: '2026-12-21T10:00:00Z' },
      { id: 2, type: 'run_failed', title: 'Lần chạy #7 bị lỗi', link: '/app/lan-chay/7', read_at: '2026-12-21T11:00:00Z', created_at: '2026-12-21T09:00:00Z' },
    ], page: 1, per_page: 20, total: 2 });
    wrap(<NotificationsPage />);
    const link = await screen.findByRole('link', { name: /Lô #12 đã chạy xong/ });
    const li = link.closest('li')!;
    expect(li.style.flexWrap).toBe('wrap');
    expect(link.style.minWidth).toBe('0px');
    expect(screen.getByRole('button', { name: 'Đã đọc' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Xóa thông báo: / })).toHaveLength(2);
  });
});

describe('BUG-R2-25: Nhật ký, ô "Người thực hiện" có độ rộng cố định', () => {
  it('oNguoiThucHien_rong280', async () => {
    api.adminApi.userOptions.mockResolvedValue([{ id: 1, full_name: 'Quản trị', email: 'admin@khdb.test' }]);
    api.adminApi.auditLogs.mockResolvedValue({ data: [], page: 1, per_page: 20, total: 0 });
    wrap(<AuditLogPage />);
    const select = await screen.findByRole('combobox', { name: 'Người thực hiện' });
    expect(select.style.width).toBe('280px');
  });
});

describe('BUG-R2-13: thanh trên trang công khai', () => {
  it('nhaNghienCuu_coLoiVaoKhuLamViecVaChuong', () => {
    auth.me = { role: 'researcher', must_change_password: false };
    wrap(<PublicLayout />);
    expect(screen.getByRole('link', { name: 'Khu làm việc' })).toBeInTheDocument();
    expect(screen.getByText('chuông thông báo')).toBeInTheDocument();
  });

  it('matKhauTam_khongCoLoiVaoKhongChuong', () => {
    auth.me = { role: 'researcher', must_change_password: true };
    wrap(<PublicLayout />);
    expect(screen.queryByRole('link', { name: 'Khu làm việc' })).toBeNull();
    expect(screen.queryByText('chuông thông báo')).toBeNull();
  });
});
