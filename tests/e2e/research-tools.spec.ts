import { expect, login, test, uniq, watchPage } from './helpers';

// Đ9: F4.2 gợi ý k-distance, F4.9 mẫu cấu hình, F6.9 biểu đồ T-S ở chi tiết lần chạy.
test.beforeEach(async ({ page }) => {
  await login(page, 'researcher');
  await page.evaluate(() => localStorage.setItem('khdb-region', '36'));
});

test('F4.2: gợi ý tham số theo thuật toán, ε gợi ý hiện trên đồ thị và điền được vào cấu hình', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/chay');
  await page.getByLabel('Tháng').selectOption('2023-07');
  await page.getByRole('radio', { name: /^DBSCAN nền F4/ }).check();
  await page.getByRole('button', { name: 'Gợi ý tham số' }).click();
  const panel = page.getByRole('region', { name: 'Gợi ý tham số' });
  await expect(panel.getByText(/ε gợi ý tại điểm gãy/)).toBeVisible();
  await expect(panel.locator('canvas')).toBeVisible();
  const eps = (await panel.locator('b.num').first().textContent())!.replace(',', '.');
  await panel.getByRole('button', { name: 'Dùng giá trị gợi ý' }).click();
  await expect(page.getByLabel('ε (bán kính)')).toHaveValue(String(Number(eps)));
  w.assertClean();
});

test('F4.9: lưu mẫu, tên trùng bị từ chối, dùng mẫu từ S10 điền lại cấu hình', async ({ page }) => {
  const w = watchPage(page, [/422 POST .*\/config-templates/, /status of 422/]);
  const name = uniq('Mẫu E2E');
  await page.goto('/app/chay');
  await page.getByRole('radio', { name: /^DBSCAN có không gian F4/ }).check();
  await page.getByLabel('ε (bán kính)').fill('0.37');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Lưu thành mẫu' }).click();
    const dlg = page.getByRole('dialog', { name: 'Lưu thành mẫu cấu hình' });
    await dlg.getByLabel('Tên mẫu').fill(name);
    await dlg.getByRole('button', { name: 'Lưu' }).click();
    if (i === 0) await expect(dlg).toHaveCount(0);
    else { await expect(dlg.getByText('Tên mẫu trùng với một mẫu khác của bạn.')).toBeVisible(); await dlg.getByRole('button', { name: 'Hủy' }).click(); }
  }
  await page.goto('/app/mau-cau-hinh');
  const row = page.getByRole('row').filter({ hasText: name });
  await row.getByRole('link', { name: 'Dùng mẫu' }).click();
  await expect(page.getByLabel('ε (bán kính)')).toHaveValue('0.37');
  await expect(page.getByRole('radio', { name: /^DBSCAN có không gian F4/ })).toBeChecked();
  w.assertClean();
});

test('F6.9: chi tiết lần chạy có biểu đồ T-S', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/lan-chay?method=network');
  await page.getByRole('link', { name: /^#\d+$/ }).first().click();
  await expect(page.getByRole('figure', { name: 'Biểu đồ T-S' }).locator('canvas')).toBeVisible();
  w.assertClean();
});
