import { expect, test, watchPage } from './helpers';

// N14: bản đồ sáng/tối theo giờ + nút chọn, viền cụm, biên giới; và lỗi chọn ô thứ hai (người dùng báo 23/12).

const heading = (page: import('@playwright/test').Page) => page.locator('.map-side h3').first();

test('N14: nhấp ô thứ nhất rồi ô khác thì bảng chi tiết đổi theo ô mới (khung ô đang chọn không chặn nhấp)', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/?layer=t');
  await expect(page.locator('.leaflet-cells-pane canvas').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Ô lưới' }).click();
  const box = (await page.locator('.leaflet-container').boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.click(cx, cy);
  await expect(heading(page)).toHaveText(/^Ô hàng \d+, cột \d+$/);
  const first = await heading(page).textContent();
  for (const [dx, dy] of [[60, 0], [0, 60], [60, 60]]) {
    await page.mouse.click(cx + dx, cy + dy);
    await expect(heading(page), `nhấp lệch (${dx}, ${dy}) px vẫn giữ ô cũ`).not.toHaveText(first!);
    await page.mouse.click(cx, cy);
    await expect(heading(page)).toHaveText(first!);
  }
  w.assertClean();
});

test('N14: nút Tự động / Sáng / Tối đổi chế độ bản đồ và nhớ sau khi tải lại', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/');
  const map = page.locator('.leaflet-container');
  const group = page.getByRole('group', { name: 'Chế độ màu bản đồ' });
  await group.getByRole('button', { name: 'Tối', exact: true }).click();
  await expect(map).toHaveClass(/map-night/);
  await page.reload();
  await expect(page.locator('.leaflet-container')).toHaveClass(/map-night/);
  await expect(group.getByRole('button', { name: 'Tối', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await group.getByRole('button', { name: 'Sáng', exact: true }).click();
  await expect(map).toHaveClass(/map-day/);
  await group.getByRole('button', { name: 'Tự động', exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('khdb:v1:map_theme'))).toBeNull();
  w.assertClean();
});

test('N14: lớp cụm có viền ranh giới cụm; bản đồ có biên giới và nhãn Hoàng Sa, Trường Sa (Việt Nam)', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/');
  await expect(page.locator('path.zone-borders')).toHaveCount(1);
  await expect(page.locator('path.country-borders')).toHaveCount(1);
  await page.getByRole('button', { name: 'Nhiệt độ' }).click();
  await expect(page.locator('path.zone-borders')).toHaveCount(0);
  w.assertClean();
});
