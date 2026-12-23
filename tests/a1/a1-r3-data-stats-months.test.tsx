import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

// A1 vòng 3 · KT-TH-07: trang Dữ liệu và thống kê lấy danh sách tháng theo phiên bản đang chọn;
// phiên bản lưu trữ dùng khoảng tháng riêng (qua năm), phiên bản đang dùng dùng /months.
const dataApi = vi.hoisted(() => ({
  versions: vi.fn(async () => [
    { id: 10, code: 'v2', is_active: true, period_from: '2023-06', period_to: '2023-07' },
    { id: 9, code: 'v1', is_active: false, period_from: '2020-11', period_to: '2021-02' },
  ]),
  stats: vi.fn(async () => ({ valid_cells: 8, t: { min: 1, max: 2, mean: 1.5, std: 0.1 }, s: { min: 3, max: 4, mean: 3.5, std: 0.1 } })),
  observations: vi.fn(async () => ({ data: [], page: 1, per_page: 50, total: 0 })),
}));
vi.mock('../../src/services/api', () => ({ dataApi }));
vi.mock('../../src/features/map/useMapData', () => ({ useMonths: () => ({ data: { months: ['2023-06', '2023-07'], published: {} } }) }));
vi.mock('../../src/features/region/RegionGate', () => ({
  RegionGate: ({ children }: { children: (a: { regionId: number; version: { id: number } }) => ReactNode }) => <>{children({ regionId: 1, version: { id: 10 } })}</>,
}));
const { default: DataStatsPage } = await import('../../src/pages/app/DataStatsPage');

it('phienBanLuuTru_thangTheoKhoangRieng_quaNam', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><DataStatsPage /></QueryClientProvider>);
  await waitFor(() => expect(dataApi.stats).toHaveBeenCalledWith(10, '2023-07'));
  const month = screen.getByLabelText('Tháng');
  expect(within(month).getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual(['2023-06', '2023-07']);

  await userEvent.selectOptions(await screen.findByLabelText('Phiên bản dữ liệu'), '9');
  await waitFor(() => expect(within(month).getAllByRole('option').map((o) => o.getAttribute('value')))
    .toEqual(['2020-11', '2020-12', '2021-01', '2021-02']));
  await waitFor(() => expect(dataApi.stats).toHaveBeenLastCalledWith(9, '2021-02'));
});
