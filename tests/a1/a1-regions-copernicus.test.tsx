import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CopernicusDownload, CopernicusDownloads, ImportPreview } from '../../src/services/types';

// A1 · Tầng 1 (component) · F2.2 tải trực tiếp Copernicus ở trang Vùng (RegionsPage: khối "Tải từ Copernicus", DownloadStatus, PreviewDialog).
const dataApi = vi.hoisted(() => ({
  regions: vi.fn(), versions: vi.fn(), downloads: vi.fn(), download: vi.fn(), preview: vi.fn(), importVersion: vi.fn(),
  activateVersion: vi.fn(), deleteVersion: vi.fn(), createRegion: vi.fn(), updateRegion: vi.fn(),
}));
vi.mock('../../src/services/api', () => ({ dataApi }));

const { ToastProvider } = await import('../../src/components/Toast');
const { RegionProvider } = await import('../../src/store/RegionContext');
const { apiError } = await import('../../src/services/client');
const { default: RegionsPage } = await import('../../src/pages/admin/RegionsPage');

const REGION = { id: 41, name: 'a1-Khánh Hòa', lat_min: 10.5, lat_max: 13.5, lon_min: 108.8333, lon_max: 111.5, created_at: '2026-12-01T00:00:00Z', has_data: false, has_published: false };
const UPLOAD_ID = 'a'.repeat(64);

const preview: ImportPreview = {
  upload_id: UPLOAD_ID, file_name: 'copernicus_x_region41_2020-01_2020-03.csv', size: 1000, header: [], rows: [], errors: [],
  total_rows: 36, valid_rows: 33, skipped_rows: 3, skipped_by_reason: { nan: 3 }, cells: 11, months: 3,
  period_from: '2020-01', period_to: '2020-03', existing_version: null,
  source: { format: 'netcdf', file_name: 'copernicus_x.nc', rows: 36, months: 3, cells: 12, dropped: 3, outside: 0, step: 1, depth: 0.494,
    origin: 'copernicus', dataset: 'cmems_mod_glo_phy_my_0.083deg_P1M-m', bytes: 2097152 },
};

function dl(over: Partial<CopernicusDownload>): CopernicusDownload {
  return { id: '0b6f3c1e-8f2a-4c1d-9e7b-1a2b3c4d5e6f', region_id: REGION.id, month_from: '2020-01', month_to: '2020-03', dataset: 'cmems_mod_glo_phy_my_0.083deg_P1M-m',
    status: 'queued', created_at: '2026-12-18T01:00:00Z', started_at: null, finished_at: null, error: null, error_code: null, preview: null, ...over };
}

function list(over: Partial<CopernicusDownloads> = {}): CopernicusDownloads {
  return { configured: true, dataset: 'cmems_mod_glo_phy_my_0.083deg_P1M-m', first_month: '1993-01', max_months: 120, items: [], ...over };
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><ToastProvider><MemoryRouter><RegionProvider><RegionsPage /></RegionProvider></MemoryRouter></ToastProvider></QueryClientProvider>);
}

const section = async () => within(await screen.findByRole('region', { name: 'Tải từ Copernicus' }));

beforeEach(() => {
  localStorage.clear();
  dataApi.regions.mockResolvedValue([REGION]);
  dataApi.versions.mockResolvedValue([]);
  dataApi.downloads.mockResolvedValue(list());
});

describe('RegionsPage - tải Copernicus (F2.2)', () => {
  it('chuaCauHinhTaiKhoan_khoaNutVaGoiYNhapTay', async () => {
    dataApi.downloads.mockResolvedValue(list({ configured: false }));
    renderPage();
    const s = await section();
    expect(await s.findByText('Chưa cấu hình')).toBeInTheDocument();
    expect(s.getByRole('button', { name: 'Tải dữ liệu' })).toBeDisabled();
    expect(s.getByText(/Máy chủ chưa cấu hình tài khoản Copernicus Marine/)).toBeInTheDocument();
  });

  it('daCauHinh_bamTai_guiKhoangThangMacDinhCuaVung', async () => {
    dataApi.download.mockResolvedValue(dl({}));
    renderPage();
    const s = await section();
    expect(await s.findByText(/Mỗi lần tối đa 120 tháng/)).toBeInTheDocument();
    await userEvent.click(s.getByRole('button', { name: 'Tải dữ liệu' }));
    await vi.waitFor(() => expect(dataApi.download).toHaveBeenCalled());
    expect(dataApi.download).toHaveBeenCalledWith(41, { month_from: '2020-01', month_to: '2024-12' });
  });

  it('taiXong_lamMoiDanhSachLanTai', async () => {
    dataApi.download.mockResolvedValue(dl({}));
    renderPage();
    const s = await section();
    await s.findByText(/Mỗi lần tối đa 120 tháng/);
    const before = dataApi.downloads.mock.calls.length;
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status: 'queued' })] }));
    await userEvent.click(s.getByRole('button', { name: 'Tải dữ liệu' }));
    expect(await s.findByText('Đang chờ trong hàng đợi để tải 01/2020 - 03/2020...')).toBeInTheDocument();
    expect(dataApi.downloads.mock.calls.length).toBeGreaterThan(before);
  });

  it.each([
    ['queued', 'Đang chờ trong hàng đợi để tải 01/2020 - 03/2020...'],
    ['downloading', 'Đang tải 01/2020 - 03/2020 từ Copernicus Marine...'],
    ['converting', 'Đang chuyển NetCDF sang CSV và kiểm tra từng dòng...'],
  ] as const)('dangXuLy_%s_hienTrangThaiVaKhoaNut', async (status, label) => {
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status })] }));
    renderPage();
    const s = await section();
    expect(await s.findByText(label)).toBeInTheDocument();
    expect(s.getByRole('button', { name: 'Tải dữ liệu' })).toBeDisabled();
  });

  it('thatBaiTaiKhoan_hienLyDoVaGoiYKiemTraEnv', async () => {
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status: 'failed', error: 'a1-Tài khoản không hợp lệ.', error_code: 'credentials' })] }));
    renderPage();
    const alert = await (await section()).findByRole('alert');
    expect(alert).toHaveTextContent('Lần tải 01/2020 - 03/2020 thất bại: a1-Tài khoản không hợp lệ.');
    expect(alert).toHaveTextContent('COPERNICUSMARINE_SERVICE_USERNAME/PASSWORD');
  });

  it('thatBaiMaKhongCoGoiY_chiHienLyDo', async () => {
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status: 'failed', error: 'a1-Lỗi chuyển tệp.', error_code: 'convert' })] }));
    renderPage();
    const s = await section();
    const alert = await s.findByRole('alert');
    expect(alert).toHaveTextContent('thất bại: a1-Lỗi chuyển tệp.');
    expect(alert).not.toHaveTextContent('Thử lại sau');
    expect(s.getByRole('button', { name: 'Tải dữ liệu' })).toBeEnabled();
  });

  it('xong_hienKichThuocVaSoDongHopLe', async () => {
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status: 'done', finished_at: '2026-12-18T02:00:00Z', bytes: 2097152, preview })] }));
    renderPage();
    const s = await section();
    expect(await s.findByText(/Đã tải 01\/2020 - 03\/2020 \(2[.,]0 MB\)/)).toBeInTheDocument();
    expect(s.getByText(/33 dòng hợp lệ/)).toBeInTheDocument();
  });

  it('xong_xemVaXacNhanNhap_guiUploadIdCuaLanTai', async () => {
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status: 'done', finished_at: '2026-12-18T02:00:00Z', bytes: 2097152, preview })] }));
    dataApi.importVersion.mockResolvedValue({ id: 9, code: 'GLO12-a1', status: 'importing' });
    renderPage();
    await userEvent.click(await (await section()).findByRole('button', { name: 'Xem và xác nhận nhập' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Đã tải từ Copernicus Marine (cmems_mod_glo_phy_my_0.083deg_P1M-m)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận nhập' }));
    await vi.waitFor(() => expect(dataApi.importVersion).toHaveBeenCalled());
    expect(dataApi.importVersion).toHaveBeenCalledWith(41, { upload_id: UPLOAD_ID, code: undefined, on_duplicate: 'skip' });
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('xemTruocLanTai_dong_anHopThoai', async () => {
    dataApi.downloads.mockResolvedValue(list({ items: [dl({ status: 'done', finished_at: '2026-12-18T02:00:00Z', preview })] }));
    renderPage();
    await userEvent.click(await (await section()).findByRole('button', { name: 'Xem và xác nhận nhập' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('may422_hienLoiTruongThang', async () => {
    dataApi.download.mockRejectedValue(apiError(422, 'a1-Khoảng tháng sai', { month_to: ['Mỗi lần tải tối đa 120 tháng.'] }));
    renderPage();
    const s = await section();
    await s.findByText(/Mỗi lần tối đa 120 tháng ·/);
    await userEvent.click(s.getByRole('button', { name: 'Tải dữ liệu' }));
    expect(await s.findByRole('alert')).toHaveTextContent('Mỗi lần tải tối đa 120 tháng.');
  });

  it('may409_hienThongBaoDangTai', async () => {
    dataApi.download.mockRejectedValue(apiError(409, 'Vùng này đang có một lần tải chưa xong.'));
    renderPage();
    const s = await section();
    await s.findByText(/Mỗi lần tối đa 120 tháng ·/);
    await userEvent.click(s.getByRole('button', { name: 'Tải dữ liệu' }));
    expect(await s.findByRole('alert')).toHaveTextContent('Vùng này đang có một lần tải chưa xong.');
  });

  it('doiKhoangThang_guiThangDaChon', async () => {
    dataApi.download.mockResolvedValue(dl({}));
    renderPage();
    const s = await section();
    await s.findByText(/Mỗi lần tối đa 120 tháng ·/);
    const from = s.getByLabelText('Từ tháng');
    const to = s.getByLabelText('Đến tháng');
    expect(from).toHaveAttribute('min', '1993-01');
    await userEvent.clear(from);
    await userEvent.type(from, '2021-05');
    await userEvent.clear(to);
    await userEvent.type(to, '2021-08');
    await userEvent.click(s.getByRole('button', { name: 'Tải dữ liệu' }));
    await vi.waitFor(() => expect(dataApi.download).toHaveBeenCalled());
    expect(dataApi.download).toHaveBeenCalledWith(41, { month_from: '2021-05', month_to: '2021-08' });
  });
});
