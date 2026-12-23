import { emailOf, expect, login, loginViaForm, logout, MAP_CANVAS, test, watchPage } from './helpers';

// F1.1, F1.2, F1.5: đăng nhập theo vai trò, đăng xuất, chặn trang theo vai trò.

test('khách mở trang chủ: bản đồ tải, không lỗi Console/Network @cross', async ({ page }) => {
  const w = watchPage(page);
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Chọn thời gian' })).toBeVisible();
  await expect(page.locator(MAP_CANVAS).first()).toBeVisible();
  w.assertClean();
});

for (const [role, home] of [['admin', '/app/quan-tri/vung'], ['researcher', '/app/chay'], ['viewer', '/']] as const) {
  test(`${role} đăng nhập về đúng trang chủ vai trò rồi đăng xuất @cross`, async ({ page }) => {
    const w = watchPage(page);
    await loginViaForm(page, role);
    await expect(page).toHaveURL(new RegExp(`${home.replace(/\//g, '\\/')}$`));
    await logout(page);
    await expect(page).toHaveURL(/\/$/);
    w.assertClean();
  });
}

test('mật khẩu sai báo số lần còn lại; đăng nhập đúng sau đó vẫn được', async ({ page }) => {
  const w = watchPage(page, [/422 POST .*\/auth\/login/, /status of 422/]);
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill(emailOf('viewer'));
  await page.getByLabel('Mật khẩu').fill('sai-mat-khau');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('lần thử');
  await loginViaForm(page, 'viewer');
  await expect(page).toHaveURL(/\/$/);
  w.assertClean();
});

test('khách vào /app bị chuyển tới đăng nhập kèm next', async ({ page }) => {
  await page.goto('/app/du-lieu');
  await expect(page).toHaveURL(/\/dang-nhap\?next=%2Fapp%2Fdu-lieu$/);
});

test('viewer vào /app bị chặn ở /khong-co-quyen', async ({ page }) => {
  await login(page, 'viewer');
  await page.goto('/app/du-lieu');
  await expect(page).toHaveURL(/\/khong-co-quyen$/);
});

test('researcher vào trang quản trị bị chặn ở /khong-co-quyen', async ({ page }) => {
  await login(page, 'researcher');
  await page.goto('/app/quan-tri/tai-khoan');
  await expect(page).toHaveURL(/\/khong-co-quyen$/);
});

test('next trỏ ra ngoài bị bỏ qua sau đăng nhập', async ({ page }) => {
  await loginViaForm(page, 'admin', '//evil.example/x');
  await expect(page).toHaveURL(/localhost:8888\/app\/quan-tri\/vung$/);
});

test('KT-TH-08: viewer không thấy mục Thông báo (F1.10 chưa có) trong menu tài khoản', async ({ page }) => {
  await login(page, 'viewer');
  await page.locator('.dropdown > button[aria-label]').click();
  await expect(page.getByRole('menuitem', { name: 'Đăng xuất' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Thông báo' })).toHaveCount(0);
});
