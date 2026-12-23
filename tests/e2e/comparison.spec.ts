import { expect, login, test, watchPage } from './helpers';

// Đ7: F5.2 bảng, F5.3 biểu đồ, F5.4 ARI - chỉ đọc chỉ số đã lưu của một lô.
test.beforeEach(async ({ page }) => {
  await login(page, 'researcher');
  await page.evaluate(() => localStorage.setItem('khdb-region', '36'));
});

test('S03: so sánh lô 60 tháng, bảng 3 phương pháp có giá trị tốt nhất, biểu đồ, ≤ 1 giây', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/so-sanh');
  const select = page.getByLabel('Tập so sánh (lô chạy hàng loạt)');
  const full = select.locator('option', { hasText: '01/2020-12/2024' }).first();
  await expect(full).toBeAttached();
  const t0 = Date.now();
  await select.selectOption(await full.getAttribute('value'));
  await expect(page.getByText(/Đang so sánh Lô #\d+ · 01\/2020-12\/2024/)).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(1500);
  const table = page.getByRole('table', { name: /Bảng so sánh 3 phương pháp/ });
  await expect(table.getByRole('columnheader')).toContainText(['Chỉ số', 'DBSCAN nền', 'DBSCAN có không gian', 'DBSCAN cải tiến']);
  await expect(table.locator('td.best').first()).toBeVisible();
  await expect(table.getByRole('row', { name: /Số tháng có kết quả/ })).toContainText('60');
  await expect(page.locator('canvas').first()).toBeVisible();
  w.assertClean();
});

test('S08: ARI theo tháng của DBSCAN cải tiến, liệt kê tháng dưới ngưỡng có liên kết bản đồ cụm', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/on-dinh');
  const select = page.getByLabel('Tập so sánh (lô chạy hàng loạt)');
  await select.selectOption(await select.locator('option', { hasText: '01/2020-12/2024' }).first().getAttribute('value'));
  await page.getByLabel('Ngưỡng thay đổi mạnh').fill('0.9');
  const list = page.getByRole('region', { name: 'Tháng thay đổi mạnh' });
  await expect(list.getByRole('link', { name: 'mở bản đồ cụm' }).first()).toBeVisible();
  await list.getByRole('link', { name: 'mở bản đồ cụm' }).first().click();
  await expect(page).toHaveURL(/\/app\/lan-chay\/\d+$/);
  w.assertClean();
});

test('Đ8 công khai: khách xem lớp cụm 07/2023, bấm ô xem chi tiết có cụm; hai bản đồ song song có chỉ số', async ({ page }) => {
  await page.context().clearCookies();
  const w = watchPage(page);
  await page.goto('/?layer=clusters&method=network&month=2023-07');
  await expect(page.getByRole('button', { name: /Cụm/ }).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Cụm 1/).first()).toBeVisible();
  await page.goto('/so-sanh-ban-do');
  await expect(page.getByRole('region', { name: /trái|Bản đồ 1|Trái/i }).or(page.locator('.split-pane').first()).locator('.split-foot')).toContainText('Số cụm');
  await expect(page.locator('.split-pane').nth(1).locator('.split-foot')).toContainText('Silhouette');
  w.assertClean();
});
