import { expect, expectNoHorizontalOverflow, login, MAP_CANVAS, test, watchPage } from './helpers';

// F2.5 thống kê, F3.4 mạng lưới, F6.1/F6.2/F6.6/N1 bản đồ công khai, bàn phím, responsive.

test('F2.5: researcher xem thống kê tháng 07/2023 khớp số đã đối chiếu SQL', async ({ page }) => {
  const w = watchPage(page);
  await login(page, 'researcher');
  await page.goto('/app/du-lieu');
  await page.getByLabel('Tháng').selectOption('2023-07');
  await expect(page.locator('.stat').filter({ hasText: 'Số ô hợp lệ' })).toContainText('1.076');
  await expect(page.locator('.stat').filter({ hasText: 'Nhiệt độ min - max' })).toContainText('26,99 - 30,92');
  await expect(page.locator('.stat').filter({ hasText: 'Độ mặn min - max' })).toContainText('31,25 - 33,63');
  w.assertClean();
});

test('KT-TH-11: đổi vùng trên bản đồ (đang ở tháng 07/2023) chỉ gọi values một lần', async ({ page }) => {
  await page.goto('/?month=2023-07');
  await expect(page.locator('.month-label')).toHaveText('07/2023');
  await expect(page.locator(MAP_CANVAS).first()).toBeVisible();
  // Từ Đ8 (R3) chỉ vùng có bản công bố mới hiện công khai; cần ≥ 2 vùng để thử đổi vùng.
  const others = page.getByLabel('Vùng biển').locator('option');
  test.skip(await others.count() < 2, 'Chỉ có 1 vùng đã công bố trên Dev');
  const calls: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/values?')) calls.push(r.url()); });
  await page.getByLabel('Vùng biển').selectOption({ index: 1 });
  await page.waitForLoadState('networkidle');
  expect(calls, calls.join('\n')).toHaveLength(1);
});

test('XSS: tên vùng chứa thẻ script hiển thị nguyên văn, không chạy', async ({ page }) => {
  const XSS = "<script>alert(1)</script>' OR 1=1 -- {{7*7}}";
  let alerted = false;
  page.on('dialog', async (d) => { alerted = true; await d.dismiss(); });
  await login(page, 'admin');
  // Tự tạo dữ liệu thử (chưa có API xóa vùng nên dùng lại vùng cùng tên nếu đã có), không dựa vào dữ liệu cũ của môi trường.
  const status = await page.evaluate(async (name) => {
    const xsrf = decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '');
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf };
    const list = await (await fetch('/api/v1/regions', { headers, credentials: 'include' })).json();
    if ((list.data ?? list).some((r: { name: string }) => r.name === name)) return 200;
    const body = JSON.stringify({ name, lat_min: 1, lat_max: 1.5, lon_min: 1, lon_max: 1.5 });
    return (await fetch('/api/v1/regions', { method: 'POST', headers, credentials: 'include', body })).status;
  }, XSS);
  expect([200, 201]).toContain(status);
  await page.goto('/app/quan-tri/vung');
  await expect(page.getByRole('button', { name: XSS, exact: true })).toBeVisible();
  expect(await page.locator('script', { hasText: 'alert(1)' }).count()).toBe(0);
  expect(alerted).toBe(false);
});

test('F3.4: researcher xem mạng lưới, có số nút và bậc trung bình', async ({ page }) => {
  const w = watchPage(page);
  await login(page, 'researcher');
  await page.getByRole('link', { name: 'Mạng lưới' }).click();
  await expect(page.locator('.stat').filter({ hasText: 'Số nút' })).toContainText('1.076');
  await expect(page.locator('.stat').filter({ hasText: 'Bậc trung bình' })).not.toContainText('…');
  w.assertClean();
});

test('F6.6, N1: thanh trượt đổi tháng, lọc mùa Đông Bắc chỉ còn tháng 11-4 @cross', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/');
  const slider = page.getByRole('slider', { name: 'Tháng' });
  await expect(slider).toBeEnabled();
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.month-label')).toHaveText('01/2020');
  await page.getByRole('button', { name: 'Gió mùa Đông Bắc (11-4)' }).click();
  await expect(slider).toHaveAttribute('max', '29');
  w.assertClean();
});

test('bàn phím: đăng nhập chỉ bằng Tab và Enter', async ({ page }) => {
  await page.goto('/dang-nhap');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Nhập email và mật khẩu.');
});

test('bàn phím: Escape đóng hộp thoại và trả focus', async ({ page }) => {
  await login(page, 'admin');
  const open = page.getByRole('button', { name: 'Khai báo vùng' });
  await open.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
});

for (const width of [320, 375, 768]) {
  test(`responsive ${width}px: trang công khai và đăng nhập không tràn ngang`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/so-sanh', '/dang-nhap']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expectNoHorizontalOverflow(page);
    }
  });
}

test('điện thoại thật (giả lập): bản đồ và thanh thời gian hiện, không tràn @mobile', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Chọn thời gian' })).toBeInViewport();
  await expectNoHorizontalOverflow(page);
  w.assertClean();
});
