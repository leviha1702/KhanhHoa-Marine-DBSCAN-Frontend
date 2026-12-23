import { expect, expectNoHorizontalOverflow, login, test, watchPage } from './helpers';

// Lỗi kiểm thử 7 tầng vòng 3 (docs/02-ky-thuat/2026-12-21-kiem-thu-7-tang-vong-3.md)

test('BUG-R3-A3-1: trang Thông báo ở 360 px không tràn ngang, nút xóa nằm trong khung nhìn', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const w = watchPage(page);
  await login(page, 'researcher', '/app/thong-bao');
  const items = page.locator('main li');
  await expect(items.first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const vw = 360;
  const list = page.locator('main ul.table-wrap');
  const { sw, cw } = await list.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(sw, `danh sách tràn ngang ${sw} > ${cw}`).toBeLessThanOrEqual(cw);
  const buttons = page.getByRole('button', { name: /^Xóa thông báo: / });
  const n = await buttons.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const box = await buttons.nth(i).boundingBox();
    expect(box, `nút xóa #${i}`).not.toBeNull();
    expect(box!.x + box!.width, `nút xóa #${i} vượt khung nhìn`).toBeLessThanOrEqual(vw);
  }
  w.assertClean();
});

test('BUG-R3-A2-4: bấm lưu khi mặt nạ đất liền chưa tải xong vẫn chặn khung trên đất, không gửi POST /regions', async ({ page }) => {
  const w = watchPage(page);
  const posts: number[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/v1\/regions$/.test(r.url())) posts.push(Date.now()); });
  await login(page, 'admin', '/app/quan-tri/vung');
  await page.route(/land-bien-dong/, async (r) => { await new Promise((x) => setTimeout(x, 4000)); await r.continue(); });
  await page.getByRole('button', { name: 'Khai báo vùng' }).click();
  const dlg = page.getByRole('dialog', { name: 'Khai báo vùng nghiên cứu' });
  await dlg.getByLabel('Tên vùng').fill(`r3-dat-${Date.now().toString(36)}`);
  const coords = dlg.getByRole('group', { name: /Tọa độ khung vùng/ });
  await coords.getByLabel('Vĩ độ min (°N)').fill('12.5');
  await coords.getByLabel('Vĩ độ max (°N)').fill('13');
  await coords.getByLabel('Kinh độ min (°E)').fill('107.9167');
  await coords.getByLabel('Kinh độ max (°E)').fill('108.4167');
  await page.getByRole('button', { name: 'Xác nhận và lưu' }).click();
  await expect(dlg.locator('.alert').filter({ hasText: 'Khung chủ yếu là đất liền' })).toBeVisible({ timeout: 15_000 });
  expect(posts, 'không gửi POST /regions cho khung trên đất').toEqual([]);
  await expect(dlg).toBeVisible();
  w.assertClean();
});
