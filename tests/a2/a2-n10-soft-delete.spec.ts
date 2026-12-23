import { type Browser, type Page } from '@playwright/test';
import { emailOf, expect, login, test, uniq, watchPage } from '../e2e/helpers';

// Agent A2 vòng 2 - N10 xóa mềm tài khoản (F1.4 bước 5, 6). Dữ liệu tạo ra mang tiền tố a2-n10.

/** Gọi API từ trong trang (cùng origin, cookie phiên + X-XSRF-TOKEN như giao diện). */
async function api(page: Page, method: string, url: string, body?: unknown): Promise<{ status: number; json: any }> {
  return page.evaluate(async ({ method, url, body }) => {
    const xsrf = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '');
    const r = await fetch(url, {
      method, credentials: 'include',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  }, { method, url, body });
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

/** Tạo tài khoản qua API của admin (mật khẩu tạm do hệ thống sinh). */
async function createAccount(admin: Page, name: string, email: string): Promise<{ id: number; temp: string }> {
  const r = await api(admin, 'POST', '/api/v1/users', { name, email, role: 'researcher' });
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  return { id: r.json.user.id, temp: r.json.temporary_password };
}

/** Mở một phiên đăng nhập của tài khoản trong trình duyệt riêng; trả về trang của phiên đó. */
async function openSession(browser: Browser, email: string, password: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route(/tile\.openstreetmap\.org|server\.arcgisonline\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
  await loginAs(page, email, password);
  await expect(page).toHaveURL(/\/doi-mat-khau\?batbuoc=1/);
  expect((await api(page, 'GET', '/api/v1/auth/me')).status).toBe(200);
  return { ctx, page };
}

test('N10 F1.4: xóa tài khoản → ẩn khỏi danh sách, hiện ở bộ lọc Đã xóa, không đăng nhập được; khôi phục → hiện lại', async ({ page, browser }) => {
  const w = watchPage(page);
  await login(page, 'admin');
  const email = `${uniq('a2-n10-ui')}@khdb.test`;
  const name = `a2-n10 ${email.split('@')[0]}`;
  const { temp } = await createAccount(page, name, email);

  await page.goto('/app/quan-tri/tai-khoan');
  await page.getByLabel('Tìm theo tên hoặc email').fill(emailOf('admin'));
  await expect(page.getByRole('row').filter({ hasText: emailOf('admin') }).getByRole('button', { name: /^Xóa / })).toBeDisabled();

  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  const row = page.getByRole('row').filter({ hasText: email });
  await expect(row.getByText('Hoạt động')).toBeVisible();
  await row.getByRole('button', { name: `Xóa ${name}` }).click();
  const dlg = page.getByRole('dialog', { name: `Xóa tài khoản ${name}?` });
  await expect(dlg).toContainText(email);
  await dlg.getByRole('button', { name: 'Xóa tài khoản' }).click();
  await expect(page.getByText(`Đã xóa tài khoản ${name}`)).toBeVisible();
  await expect(row).toHaveCount(0);
  await expect(page.getByText('Không tìm thấy tài khoản')).toBeVisible();

  // Tài khoản đã xóa không đăng nhập được (cùng thông báo như email không có tài khoản).
  const other = await browser.newContext();
  const op = await other.newPage();
  const ow = watchPage(op, [/422 POST .*\/auth\/login/, /status of 422/]);
  await loginAs(op, email, temp);
  await expect(op.getByText('Email hoặc mật khẩu không đúng.')).toBeVisible();
  await expect(op).toHaveURL(/\/dang-nhap/);
  ow.assertClean();
  await other.close();

  await page.getByLabel('Hiển thị').selectOption('deleted');
  const deletedRow = page.getByRole('row').filter({ hasText: email });
  await expect(deletedRow.getByText('Đã xóa', { exact: true })).toBeVisible();
  await deletedRow.getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page.getByText(`Đã khôi phục tài khoản ${name}`)).toBeVisible();
  await expect(deletedRow).toHaveCount(0);

  await page.getByLabel('Hiển thị').selectOption('active');
  await expect(page.getByRole('row').filter({ hasText: email }).getByText('Hoạt động')).toBeVisible();
  w.assertClean();
});

test('N10 F1.4 bước 5: phiên đang mở của tài khoản bị xóa không sống lại sau khi khôi phục', async ({ page, browser }) => {
  const w = watchPage(page);
  await login(page, 'admin');
  const email = `${uniq('a2-n10-ss')}@khdb.test`;
  const { id, temp } = await createAccount(page, `a2-n10 ${email.split('@')[0]}`, email);
  const s = await openSession(browser, email, temp);
  try {
    expect((await api(page, 'DELETE', `/api/v1/users/${id}`)).status).toBe(204);
    expect((await api(s.page, 'GET', '/api/v1/auth/me')).status, 'ngay sau khi xóa').toBe(401);
    expect((await api(page, 'POST', `/api/v1/users/${id}/restore`)).status).toBe(200);
    expect((await api(s.page, 'GET', '/api/v1/auth/me')).status, '"hủy mọi phiên": phiên cũ không dùng lại được sau khôi phục').toBe(401);
  } finally {
    await s.ctx.close();
  }
  w.assertClean();
});

test('N10 F1.4 bước 5: xóa rồi khôi phục khi phiên chưa gửi yêu cầu nào → phiên cũ vẫn bị hủy', async ({ page, browser }) => {
  const w = watchPage(page);
  await login(page, 'admin');
  const email = `${uniq('a2-n10-sq')}@khdb.test`;
  const { id, temp } = await createAccount(page, `a2-n10 ${email.split('@')[0]}`, email);
  const s = await openSession(browser, email, temp);
  try {
    expect((await api(page, 'DELETE', `/api/v1/users/${id}`)).status).toBe(204);
    expect((await api(page, 'POST', `/api/v1/users/${id}/restore`)).status).toBe(200);
    expect((await api(s.page, 'GET', '/api/v1/auth/me')).status, '"hủy mọi phiên": phiên mở trước khi xóa').toBe(401);
  } finally {
    await s.ctx.close();
  }
  w.assertClean();
});

test('F1.4 bước 4: khóa rồi mở khóa khi phiên chưa gửi yêu cầu nào → phiên cũ vẫn bị hủy', async ({ page, browser }) => {
  const w = watchPage(page);
  await login(page, 'admin');
  const email = `${uniq('a2-n10-lk')}@khdb.test`;
  const { id, temp } = await createAccount(page, `a2-n10 ${email.split('@')[0]}`, email);
  const s = await openSession(browser, email, temp);
  try {
    expect((await api(page, 'PATCH', `/api/v1/users/${id}`, { is_active: false })).status).toBe(200);
    expect((await api(page, 'PATCH', `/api/v1/users/${id}`, { is_active: true })).status).toBe(200);
    expect((await api(s.page, 'GET', '/api/v1/auth/me')).status, '"tài khoản bị khóa bị hủy phiên đang mở"').toBe(401);
  } finally {
    await s.ctx.close();
  }
  w.assertClean();
});
