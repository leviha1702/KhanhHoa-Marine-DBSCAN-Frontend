import { resolve } from 'node:path';
import { expect, login, test, uniq, watchPage } from './helpers';

// F1.4 tài khoản, F2.1 vùng, F2.3/F2.4/F2.6 nhập CSV và phiên bản, trên vùng thử "Vùng thử tích hợp" (id 37, chỉ dùng cho kiểm thử).
const TEST_REGION = 'Vùng thử tích hợp (đã sửa)';
const FIXTURE = resolve(import.meta.dirname, 'fixtures/vung-thu-2024-10.csv');

test.beforeEach(async ({ page }) => { await login(page, 'admin'); });

test('F1.4: tạo tài khoản, hiện mật khẩu tạm một lần, tìm thấy trong danh sách', async ({ page }) => {
  const w = watchPage(page);
  const email = `${uniq('e2e')}@khdb.test`;
  await page.goto('/app/quan-tri/tai-khoan');
  await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
  const form = page.getByRole('dialog', { name: 'Thêm tài khoản' });
  await form.getByLabel('Họ tên').fill('Người thử E2E');
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Vai trò (F1.5)').selectOption('viewer');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByRole('dialog', { name: 'Mật khẩu tạm' })).toBeVisible();
  await page.getByRole('button', { name: 'Đã ghi lại' }).click();
  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  await expect(page.getByRole('cell', { name: email })).toBeVisible();
  w.assertClean();
});

test('F1.4: email trùng báo lỗi ngay tại trường', async ({ page }) => {
  const w = watchPage(page, [/422 POST .*\/users/, /status of 422/]);
  await page.goto('/app/quan-tri/tai-khoan');
  await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
  const form = page.getByRole('dialog', { name: 'Thêm tài khoản' });
  await form.getByLabel('Họ tên').fill('Trùng');
  await form.getByLabel('Email').fill('researcher@khdb.test');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByRole('dialog').getByText('Email đã được dùng.')).toBeVisible();
  w.assertClean();
});

test('F2.1: tên vùng trống bị chặn ở giao diện, không gửi request', async ({ page }) => {
  let posted = false;
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/regions')) posted = true; });
  await page.goto('/app/quan-tri/vung');
  await page.getByRole('button', { name: 'Khai báo vùng' }).click();
  await page.getByRole('button', { name: 'Xác nhận và lưu' }).click();
  await expect(page.getByText('Vui lòng nhập tên.')).toBeVisible();
  expect(posted).toBe(false);
});

test('F2.3, F2.4, F2.6: xem trước tệp có dòng lỗi, nhập, rồi xóa phiên bản vừa nhập', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/app/quan-tri/vung');
  await page.getByRole('button', { name: TEST_REGION, exact: true }).click();
  await page.getByLabel('Chọn tệp CSV').setInputFiles(FIXTURE);
  const dlg = page.getByRole('dialog', { name: /Kiểm tra tệp/ });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText('Tổng số dòng')).toBeVisible();
  await expect(dlg.getByRole('alert').or(dlg.locator('.alert')).filter({ hasText: 'Bỏ qua 4 dòng' })).toBeVisible();
  const code = uniq('E2E').slice(0, 20);
  await dlg.getByLabel('Mã phiên bản (tùy chọn)').fill(code);
  await dlg.getByRole('button', { name: 'Xác nhận nhập' }).click();
  const row = page.getByRole('row').filter({ hasText: code });
  await expect(row.getByText('Lưu trữ')).toBeVisible({ timeout: 20_000 });
  await expect(row).toContainText('Mới 56');

  await test.step('KT-TH-07: trang Dữ liệu, chọn phiên bản lưu trữ vừa nhập thì chỉ còn tháng 10/2024', async () => {
    await page.goto('/app/du-lieu');
    await page.getByLabel('Vùng làm việc').selectOption({ label: 'Vùng thử tích hợp (đã sửa)' });
    await page.getByLabel('Phiên bản dữ liệu').selectOption({ label: code });
    // soft: vẫn chạy tiếp để xóa phiên bản vừa nhập, không để rác trên Dev
    await expect.soft(page.getByLabel('Tháng').locator('option')).toHaveText(['10/2024']);
    await expect.soft(page.locator('.stat').filter({ hasText: 'Số ô hợp lệ' })).toContainText('56');
    await page.goto('/app/quan-tri/vung');
    await page.getByRole('button', { name: TEST_REGION, exact: true }).click();
  });

  await row.getByRole('button', { name: `Xóa phiên bản ${code}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa' }).click();
  await expect(page.getByText(/Đã xóa 56 dòng số đo/)).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: code })).toHaveCount(0);
  w.assertClean();
});

test('F2.4: tệp không phải CSV bị từ chối', async ({ page }) => {
  const w = watchPage(page, [/422 POST .*\/preview/, /status of 422/]);
  await page.goto('/app/quan-tri/vung');
  await page.getByRole('button', { name: TEST_REGION, exact: true }).click();
  await page.getByLabel('Chọn tệp CSV').setInputFiles({ name: 'du-lieu.txt', mimeType: 'text/plain', buffer: Buffer.from('xin chao') });
  await expect(page.locator('.alert').filter({ hasText: /csv|CSV|cột/ })).toBeVisible();
  w.assertClean();
});

test('KT-TH-06: trang Vùng giữ vùng đang chọn sau khi tải lại', async ({ page }) => {
  await page.goto('/app/quan-tri/vung');
  await page.getByRole('button', { name: TEST_REGION, exact: true }).click();
  const heading = page.getByRole('heading', { name: `Dữ liệu vùng ${TEST_REGION}` });
  await test.step('trước khi tải lại', async () => { await expect(heading).toBeVisible(); });
  await page.reload();
  await test.step('sau khi tải lại', async () => { await expect(heading).toBeVisible(); });
});
