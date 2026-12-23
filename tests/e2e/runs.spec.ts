import { expect, login, MAP_CANVAS, test, watchPage } from './helpers';

// Đ5: F4.1 cấu hình, F4.3-F4.5 chạy qua hàng đợi, F4.7 lịch sử và chi tiết, F5.1 chỉ số. Vùng Khánh Hòa, tháng 07/2023.
test.beforeEach(async ({ page }) => {
  await login(page, 'researcher');
  await page.evaluate(() => localStorage.setItem('khdb-region', '36'));
});

for (const [method, label] of [['baseline', 'DBSCAN nền'], ['network', 'DBSCAN cải tiến']] as const) {
  test(`chạy ${method} tháng 07/2023 → hoàn thành, có chỉ số, bản đồ cụm`, async ({ page }) => {
    const w = watchPage(page);
    await page.goto('/app/chay');
    await page.getByLabel('Tháng').selectOption('2023-07');
    await page.getByRole('radio', { name: new RegExp(`^${label} F4`) }).check();
    await page.getByRole('button', { name: 'Chạy', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Trạng thái lần chạy' });
    await expect(panel.getByText('Hoàn thành')).toBeVisible({ timeout: 20_000 });
    await expect(panel.locator('dd').first()).not.toHaveText('-');
    await panel.getByRole('link', { name: 'Xem bản đồ cụm' }).click();
    await expect(page.locator(MAP_CANVAS).first()).toBeVisible();
    await expect(page.getByRole('region', { name: 'Thông tin cụm' }).getByRole('row')).not.toHaveCount(0);
    w.assertClean();
  });
}

test('chạy lại cùng tham số dùng lại lần chạy cũ', async ({ page }) => {
  await page.goto('/app/chay');
  await page.getByLabel('Tháng').selectOption('2023-07');
  await page.getByRole('radio', { name: /^DBSCAN nền F4/ }).check();
  await page.getByRole('button', { name: 'Chạy', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Trạng thái lần chạy' }).getByText('Hoàn thành')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Chạy', exact: true }).click();
  await expect(page.getByText(/^Dùng lại lần chạy #\d+/)).toBeVisible();
});

test('ε = 0 bị chặn ngay ô ε', async ({ page }) => {
  const w = watchPage(page, [/422 POST .*\/runs/, /status of 422/]);
  await page.goto('/app/chay');
  await page.getByLabel('ε (bán kính)').fill('0');
  await page.getByRole('button', { name: 'Chạy', exact: true }).click();
  await expect(page.getByText('ε phải lớn hơn 0.')).toBeVisible();
  w.assertClean();
});

test('lịch sử lần chạy lọc theo thuật toán, không còn nhãn Đợt sau ở S05, S07', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/lan-chay');
  await expect(page.getByRole('link', { name: 'Cấu hình và chạy' })).not.toContainText('Đợt sau');
  await expect(page.getByRole('link', { name: 'Lịch sử lần chạy' })).not.toContainText('Đợt sau');
  await expect(page.getByRole('row').nth(1)).toBeVisible();
  w.assertClean();
});

test('S06: tạo lô 2 tháng × 3 thuật toán → xong, có thông báo trên chuông @batch', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/lo');
  await page.getByLabel('Từ tháng').selectOption('2021-03');
  await page.getByLabel('Đến tháng').selectOption('2021-04');
  await page.getByLabel('ε', { exact: true }).fill(String(0.31 + Math.floor(Math.random() * 1000) / 100000));
  await page.getByRole('button', { name: /^Tạo lô \(6 lần chạy\)/ }).click();
  // Vòng 2: bám theo đúng lô vừa tạo. Tìm dòng theo khoảng tháng từng khớp lô cũ đã xong, test qua ngay rồi reload hủy luôn request tạo lô.
  const created = page.getByText(/Đã tạo lô #\d+: 6 lần chạy/);
  await expect(created).toBeVisible();
  const id = (await created.textContent())!.match(/#(\d+)/)![1];
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: `#${id}`, exact: true }) });
  await expect(row).toContainText('03/2021 - 04/2021');
  await expect(row.getByText('Hoàn thành')).toBeVisible({ timeout: 60_000 });
  await expect(row).toContainText('6/6 xong');
  await page.reload();
  const bell = page.getByRole('button', { name: /Thông báo/ });
  await bell.click();
  await expect(page.getByText(new RegExp(`Lô #${id} đã chạy xong: 6 thành công`))).toBeVisible();
  w.assertClean();
});
