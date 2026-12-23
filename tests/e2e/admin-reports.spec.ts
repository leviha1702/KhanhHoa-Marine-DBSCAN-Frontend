import { readFile } from 'node:fs/promises';
import { expect, login, MAP_CANVAS, test, uniq, watchPage } from './helpers';

// Đ10: F1.6 nhật ký, F1.7 đặt lại mật khẩu, F5.5 xuất báo cáo (PDF/Excel/CSV từ máy chủ, PNG ở trình duyệt).

test('F1.7 + F1.6: đặt lại mật khẩu cấp mật khẩu tạm, nhật ký lọc ra đúng thao tác', async ({ page }) => {
  const w = watchPage(page);
  await login(page, 'admin');
  const email = `${uniq('e2e-reset')}@khdb.test`;
  await page.goto('/app/quan-tri/tai-khoan');
  await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
  const form = page.getByRole('dialog', { name: 'Thêm tài khoản' });
  await form.getByLabel('Họ tên').fill('Người thử đặt lại');
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Vai trò (F1.5)').selectOption('viewer');
  await page.getByRole('button', { name: 'Lưu' }).click();
  const first = (await page.getByRole('dialog', { name: 'Mật khẩu tạm' }).locator('.section-band.mono').textContent())!.trim();
  await page.getByRole('button', { name: 'Đã ghi lại' }).click();
  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  await page.getByRole('row').filter({ hasText: email }).getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  await page.getByRole('button', { name: 'Cấp mật khẩu tạm' }).click();
  const temp = page.getByRole('dialog', { name: 'Mật khẩu tạm' });
  await expect(temp).toBeVisible();
  const second = (await temp.locator('.section-band.mono').textContent())!.trim();
  expect(second).not.toBe(first);
  await page.getByRole('button', { name: 'Đã ghi lại' }).click();

  await page.goto('/app/quan-tri/nhat-ky');
  await page.getByLabel('Loại thao tác').selectOption('user');
  const today = new Date().toLocaleDateString('sv-SE');
  await page.getByLabel('Từ ngày').fill(today);
  await expect(page.getByRole('row').filter({ hasText: 'Đặt lại mật khẩu' }).first()).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Đăng nhập' })).toHaveCount(0);
  await page.getByLabel('Đến ngày').fill('2020-01-01');
  await expect(page.getByText('Ngày kết thúc trước ngày bắt đầu.')).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ lọc' }).click();
  await expect(page.getByLabel('Loại thao tác')).toHaveValue('');
  w.assertClean();
});

test('F1.6: lọc theo người thực hiện', async ({ page }) => {
  const w = watchPage(page);
  await login(page, 'admin');
  await page.goto('/app/quan-tri/nhat-ky');
  const who = page.getByLabel('Người thực hiện');
  const opt = who.locator('option', { hasText: 'researcher@khdb.test' });
  await expect(opt).toHaveCount(1);
  const id = (await opt.getAttribute('value'))!;
  await Promise.all([page.waitForResponse((r) => r.url().includes(`/audit-logs?`) && r.url().includes(`user_id=${id}`)), who.selectOption(id)]);
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  for (const t of await rows.allTextContents()) expect(t).toContain('researcher@khdb.test');
  w.assertClean();
});

for (const format of ['pdf', 'xlsx', 'csv'] as const) {
  test(`F5.5: tạo báo cáo ${format.toUpperCase()} trong hàng đợi rồi tải tệp đúng định dạng`, async ({ page }) => {
    const w = watchPage(page);
    await login(page, 'researcher');
    await page.evaluate(() => localStorage.setItem('khdb-region', '36'));
    const name = uniq(`Báo cáo E2E ${format}`);
    await page.goto('/app/bao-cao');
    await page.getByLabel('Tên báo cáo').fill(name);
    await page.getByLabel('Định dạng').selectOption(format);
    await page.getByRole('button', { name: 'Tạo báo cáo' }).click();
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row.getByText('Sẵn sàng')).toBeVisible({ timeout: 30_000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: 'Tải về' }).click()]);
    expect(dl.suggestedFilename()).toMatch(new RegExp(`\\.${format}$`));
    const buf = await readFile((await dl.path())!);
    if (format === 'pdf') expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    else if (format === 'xlsx') expect(buf.subarray(0, 2).toString()).toBe('PK');
    else expect(buf.toString('utf8')).toContain('Silhouette');
    w.assertClean();
  });
}

test('F5.5: không chọn nội dung bị chặn với thông báo tại trường', async ({ page }) => {
  const w = watchPage(page, [/422 POST .*\/reports/, /status of 422/]);
  await login(page, 'researcher');
  await page.evaluate(() => localStorage.setItem('khdb-region', '36'));
  await page.goto('/app/bao-cao');
  for (const l of ['Cấu hình lô chạy', 'Bảng chỉ số theo tháng và trung bình', 'Biểu đồ Silhouette, ARI theo tháng', 'Bản đồ cụm tháng cuối (3 phương pháp)']) await page.getByLabel(l).uncheck();
  await page.getByRole('button', { name: 'Tạo báo cáo' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Chọn ít nhất một nội dung.' })).toBeVisible();
  w.assertClean();
});

test('F5.5: tải PNG biểu đồ so sánh, ARI và bản đồ cụm', async ({ page }) => {
  const w = watchPage(page);
  await login(page, 'researcher');
  await page.evaluate(() => localStorage.setItem('khdb-region', '36'));
  const png = async (name: string | RegExp) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).first().click()]);
    expect(dl.suggestedFilename()).toMatch(/\.png$/);
    const buf = await readFile((await dl.path())!);
    expect(buf.subarray(1, 4).toString()).toBe('PNG');
    expect(buf.length).toBeGreaterThan(2000);
    if (process.env.E2E_SAVE_DIR) await dl.saveAs(`${process.env.E2E_SAVE_DIR}/${dl.suggestedFilename()}`);
  };
  await page.goto('/app/so-sanh');
  await expect(page.locator('figure canvas').first()).toBeVisible();
  await png('Tải PNG');
  await page.goto('/app/on-dinh');
  await expect(page.locator('figure canvas').first()).toBeVisible();
  await png('Tải PNG');
  await page.goto('/app/lan-chay?method=network');
  await page.getByRole('link', { name: /^#\d+$/ }).first().click();
  await expect(page.locator(MAP_CANVAS).first()).toBeVisible();
  await png('Tải PNG bản đồ');
  w.assertClean();
});
