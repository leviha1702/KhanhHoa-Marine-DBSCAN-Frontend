import { resolve } from 'node:path';
import { expect, login, test, uniq, watchPage } from './helpers';

// F2.2 (phần đọc tệp): thả tệp NetCDF GLORYS12V1 thật vào khung nhập; máy chủ chuyển sang CSV, neo hàng/cột theo ô sẵn có của vùng.
// Dùng vùng thử 37 (56 ô, hàng từ 6, cột từ 14), nhập rồi xóa ngay để không để rác trên Dev.
const TEST_REGION = 'Vùng thử tích hợp (đã sửa)';
const NC = resolve(import.meta.dirname, '../../../data/copernicus/cmems_mod_glo_phy_my_0.083deg_P1M-m_thetao-so-uo-vo_108.83E-111.50E_10.50N-13.50N_0.49m_2020-01-01-2024-12-01.nc');

test('F2.2: nhập tệp .nc - chuyển sang CSV, chỉ giữ ô trong khung vùng, nhập rồi xóa', async ({ page }) => {
  test.setTimeout(90_000);
  const w = watchPage(page);
  await login(page, 'admin', '/app/quan-tri/vung');
  await page.getByRole('button', { name: TEST_REGION, exact: true }).click();
  await page.getByLabel('Chọn tệp CSV hoặc NetCDF').setInputFiles(NC);
  const dlg = page.getByRole('dialog', { name: /Kiểm tra tệp/ });
  await expect(dlg).toBeVisible({ timeout: 30_000 });
  await expect(dlg.locator('.alert').filter({ hasText: 'Đã chuyển từ NetCDF' })).toContainText('60 tháng, 1.076 ô biển');
  await expect(dlg.locator('.stat').filter({ hasText: 'Số ô biển' })).toContainText('56');
  await expect(dlg.locator('.stat').filter({ hasText: 'Khoảng tháng' })).toContainText('01/2020 - 12/2024');
  const code = uniq('NC').slice(0, 20);
  await dlg.getByLabel('Mã phiên bản (tùy chọn)').fill(code);
  await dlg.getByRole('button', { name: 'Xác nhận nhập' }).click();
  const row = page.getByRole('row').filter({ hasText: code });
  await expect(row.getByText('Lưu trữ')).toBeVisible({ timeout: 30_000 });
  await expect(row).toContainText('Mới 3.360');

  await row.getByRole('button', { name: `Xóa phiên bản ${code}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa' }).click();
  await expect(page.getByText(/Đã xóa 3\.360 dòng số đo/)).toBeVisible();
  w.assertClean();
});
