import { expect, login, logout, MAP_CANVAS, test, uniq, watchPage } from './helpers';

// Đ11: F1.8 gửi phản hồi (kể cả chưa đăng nhập, kèm ảnh), F1.9 quản lý phản hồi, F6.8 vector dòng chảy.
// Lưu ý: máy chủ chặn 5 phản hồi/giờ/IP (F1.8); mỗi lần chạy tệp này gửi 2 phản hồi.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

test('F1.8 + F1.9: người xem gửi phản hồi kèm ảnh, quản trị xem ảnh, xử lý, đưa vào roadmap', async ({ page }) => {
  const w = watchPage(page);
  const text = uniq('Thanh trượt tháng bị giật trên điện thoại');
  await page.goto('/');
  await page.getByRole('button', { name: 'Phản hồi' }).click();
  const dlg = page.getByRole('dialog', { name: 'Gửi phản hồi' });
  await dlg.getByLabel('Loại').selectOption('question');
  await dlg.getByLabel('Nội dung').fill(text);
  await dlg.getByLabel('Email liên hệ (tùy chọn)').fill('nguoixem@example.com');
  await dlg.getByLabel('Ảnh chụp màn hình (tùy chọn)').setInputFiles([png('man-hinh-1.png'), png('man-hinh-2.png')]);
  await dlg.getByLabel('Ảnh chụp màn hình (tùy chọn)').setInputFiles([{ name: 'ghi-chu.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }]);
  await expect(dlg.getByText('ghi-chu.txt: chỉ nhận ảnh PNG, JPG hoặc WebP.')).toBeVisible();
  await expect(dlg.getByRole('list', { name: 'Ảnh đã chọn' }).getByRole('listitem')).toHaveCount(2);
  await dlg.getByRole('button', { name: 'Gửi phản hồi' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã gửi phản hồi' })).toBeVisible();

  await login(page, 'admin', '/app/quan-tri/phan-hoi');
  await page.getByLabel('Loại').selectOption('question');
  const row = page.getByRole('row').filter({ hasText: text });
  await expect(row.getByText('nguoixem@example.com')).toBeVisible();
  await expect(row.getByText('2 ảnh')).toBeVisible();
  await row.getByRole('button', { name: /^Xem phản hồi #\d+$/ }).click();
  const detail = page.getByRole('dialog', { name: /^Phản hồi #\d+$/ });
  await expect(detail.getByText('/', { exact: true })).toBeVisible();
  const imgs = detail.getByRole('img', { name: /^Ảnh \d của phản hồi/ });
  await expect(imgs).toHaveCount(2);
  await expect.poll(() => imgs.first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await detail.getByLabel('Trạng thái').selectOption('done');
  await detail.getByLabel('Ghi chú xử lý').fill('Đã sửa ở N1');
  await detail.getByLabel('Đưa vào roadmap (lỗi cần sửa ở đợt sau)').check();
  await detail.getByRole('button', { name: 'Lưu' }).click();
  await expect(detail).toHaveCount(0);
  await expect(row.getByText('Đã xử lý')).toBeVisible();
  await expect(row.getByText('Roadmap')).toBeVisible();
  w.assertClean();
});

test('F1.8 + F1.10: người gửi có tài khoản nhận thông báo khi phản hồi được xử lý', async ({ page }) => {
  const w = watchPage(page);
  const text = uniq('Góp ý thêm xuất GeoJSON');
  await login(page, 'researcher');
  await page.getByRole('button', { name: 'Phản hồi' }).click();
  const dlg = page.getByRole('dialog', { name: 'Gửi phản hồi' });
  await expect(dlg.getByText('researcher@khdb.test')).toBeVisible();
  await expect(dlg.getByLabel('Email liên hệ (tùy chọn)')).toHaveCount(0);
  await dlg.getByLabel('Loại').selectOption('idea');
  await dlg.getByLabel('Nội dung').fill(text);
  await dlg.getByRole('button', { name: 'Gửi phản hồi' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã gửi phản hồi' })).toBeVisible();
  await logout(page);

  await login(page, 'admin', '/app/quan-tri/phan-hoi');
  const row = page.getByRole('row').filter({ hasText: text });
  await row.getByRole('button', { name: /^Xem phản hồi #\d+$/ }).click();
  const detail = page.getByRole('dialog', { name: /^Phản hồi #\d+$/ });
  const id = (await detail.getByRole('heading').first().textContent())!.match(/#(\d+)/)![1];
  await detail.getByLabel('Trạng thái').selectOption('rejected');
  await expect(detail.getByText('Người gửi sẽ nhận thông báo khi lưu.')).toBeVisible();
  await detail.getByRole('button', { name: 'Lưu' }).click();
  await expect(detail).toHaveCount(0);
  await logout(page);

  await login(page, 'researcher', '/app/thong-bao');
  // N12 (Frontend 93ef302) thêm nút "Xóa thông báo: <tiêu đề>" có chữ ẩn trùng tiêu đề → tìm đúng liên kết thông báo (A2 vòng 3)
  await expect(page.getByRole('link', { name: `Phản hồi #${id} của bạn: Không xử lý`, exact: true })).toBeVisible();
  w.assertClean();
});

test('F6.8: bật lớp vector dòng chảy vẽ mũi tên từ uo, vo', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/');
  await expect(page.locator(MAP_CANVAS).first()).toBeVisible();
  const before = await page.locator(MAP_CANVAS).count();
  await page.getByRole('button', { name: 'Vector dòng chảy' }).click();
  await expect(page.getByRole('button', { name: 'Vector dòng chảy' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.locator(MAP_CANVAS).count()).toBeGreaterThan(before);
  if (process.env.E2E_SAVE_DIR) await page.locator('.leaflet-container').screenshot({ path: `${process.env.E2E_SAVE_DIR}/f6-8-vector.png` });
  await page.getByRole('button', { name: 'Vector dòng chảy' }).click();
  await expect.poll(() => page.locator(MAP_CANVAS).count()).toBe(before);
  w.assertClean();
});
