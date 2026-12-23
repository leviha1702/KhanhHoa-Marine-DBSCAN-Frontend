import { expect, login, test, watchPage } from './helpers';

// F2.2 tải trực tiếp: kiểm khoảng tháng, gửi job tải 2 tháng cho vùng thử, theo dõi tới khi xong hoặc báo lỗi rõ ràng.
// Tài khoản hợp lệ → xem trước và hủy (không nhập vào Dev). Tài khoản sai → báo "không hợp lệ" kèm gợi ý kiểm .env.
const TEST_REGION = 'Vùng thử tích hợp (đã sửa)';

test('F2.2: tải từ Copernicus Marine - kiểm khoảng tháng, theo dõi job, kết quả hoặc lỗi rõ ràng', async ({ page }) => {
  test.setTimeout(180_000);
  const w = watchPage(page, [/422 POST .*\/downloads/, /status of 422/]);
  await login(page, 'admin', '/app/quan-tri/vung');
  await page.getByRole('button', { name: TEST_REGION, exact: true }).click();
  const panel = page.getByRole('region', { name: 'Tải từ Copernicus' });
  await expect(panel.getByText('cmems_mod_glo_phy_my_0.083deg_P1M-m')).toBeVisible();
  const btn = panel.getByRole('button', { name: 'Tải dữ liệu' });

  await panel.getByLabel('Từ tháng').fill('2020-05');
  await panel.getByLabel('Đến tháng').fill('2020-01');
  await btn.click();
  await expect(panel.getByText('Tháng kết thúc phải sau hoặc bằng tháng bắt đầu.')).toBeVisible();

  await panel.getByLabel('Từ tháng').fill('2020-01');
  await panel.getByLabel('Đến tháng').fill('2020-02');
  await btn.click();
  await expect(panel.getByRole('status')).toContainText(/hàng đợi|Đang tải|Đang chuyển/);
  const result = panel.locator('.alert').filter({ hasText: /Đã tải 01\/2020 - 02\/2020|Lần tải 01\/2020 - 02\/2020 thất bại/ });
  await expect(result).toBeVisible({ timeout: 150_000 });
  if (await result.getByRole('button', { name: 'Xem và xác nhận nhập' }).isVisible()) {
    await result.getByRole('button', { name: 'Xem và xác nhận nhập' }).click();
    const dlg = page.getByRole('dialog', { name: /Kiểm tra tệp/ });
    await expect(dlg.locator('.alert').filter({ hasText: 'Đã tải từ Copernicus Marine' })).toContainText('2 tháng');
    await dlg.getByRole('button', { name: 'Hủy' }).click();
  } else {
    await expect(result).toContainText('Tài khoản Copernicus Marine không hợp lệ');
    await expect(result).toContainText('COPERNICUSMARINE_SERVICE_USERNAME/PASSWORD');
  }
  await expect(btn).toBeEnabled();
  w.assertClean();
});
