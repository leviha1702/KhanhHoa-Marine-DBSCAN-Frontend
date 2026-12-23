import { type Browser, type Page } from '@playwright/test';
import { expect, login, test, uniq, watchPage } from '../e2e/helpers';

// Agent A2 vòng 3 - BUG-R2-03/12 (hủy phiên khi xóa/khóa), F1.7 đặt lại mật khẩu, F1.3 đổi mật khẩu, BUG-R2-13 (unread-count khi còn mật khẩu tạm).
// Tài khoản tạo ra mang tiền tố a2-r3; cuối test xóa mềm (N10).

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

async function newSession(browser: Browser, email: string, password: string, expectUrl: RegExp) {
  const ctx = await browser.newContext({ locale: 'vi-VN' });
  const page = await ctx.newPage();
  await page.route(/tile\.openstreetmap\.org|server\.arcgisonline\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
  await loginAs(page, email, password);
  await expect(page).toHaveURL(expectUrl);
  return { ctx, page };
}

/** Tạo tài khoản nhà nghiên cứu, đăng nhập bằng mật khẩu tạm, đổi sang mật khẩu thật; trả về id + mật khẩu. */
async function readyAccount(admin: Page, browser: Browser, tag: string) {
  const email = `${uniq(`a2-r3-${tag}`)}@khdb.test`;
  const r = await api(admin, 'POST', '/api/v1/users', { name: `a2-r3 ${tag}`, email, role: 'researcher' });
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  const pw = `A2r3-${Date.now().toString(36)}!x`;
  const s = await newSession(browser, email, r.json.temporary_password, /\/doi-mat-khau\?batbuoc=1/);
  const ch = await api(s.page, 'POST', '/api/v1/auth/change-password', { current_password: r.json.temporary_password, password: pw, password_confirmation: pw });
  expect(ch.status, JSON.stringify(ch.json)).toBe(200);
  await s.ctx.close();
  return { id: r.json.user.id as number, email, pw };
}

test('BUG-R2-03/12: khóa→mở khóa và xóa→khôi phục: phiên cũ 401 (cả /auth/session), giao diện về trang đăng nhập; đăng nhập mới dùng được', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const w = watchPage(page);
  await login(page, 'admin');
  const acc = await readyAccount(page, browser, 'ss');
  try {
    for (const [label, off, on] of [
      ['khóa/mở khóa', () => api(page, 'PATCH', `/api/v1/users/${acc.id}`, { is_active: false }), () => api(page, 'PATCH', `/api/v1/users/${acc.id}`, { is_active: true })],
      ['xóa/khôi phục', () => api(page, 'DELETE', `/api/v1/users/${acc.id}`), () => api(page, 'POST', `/api/v1/users/${acc.id}/restore`)],
    ] as const) {
      const old = await newSession(browser, acc.email, acc.pw, /\/app/);
      expect((await api(old.page, 'GET', '/api/v1/runs')).status, `${label}: trước`).toBe(200);
      expect((await off()).status, `${label}: off`).toBeLessThan(300);
      expect((await on()).status, `${label}: on`).toBe(200);
      const sess = await api(old.page, 'GET', '/api/v1/auth/session');
      expect((await api(old.page, 'GET', '/api/v1/runs')).status, `${label}: phiên cũ`).toBe(401);
      expect.soft(sess.json?.authenticated, `${label}: /auth/session của phiên đã hủy (gọi trước /runs)`).toBe(false);
      // Phiên cũ mở lại trang khu làm việc → về trang đăng nhập
      await old.page.goto('/app/lan-chay');
      await expect(old.page).toHaveURL(/\/dang-nhap/);
      // Đăng nhập mới trên cùng trình duyệt dùng được
      await old.page.getByLabel('Email').fill(acc.email);
      await old.page.getByLabel('Mật khẩu').fill(acc.pw);
      await old.page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await expect(old.page).not.toHaveURL(/\/dang-nhap/);
      expect((await api(old.page, 'GET', '/api/v1/runs')).status, `${label}: đăng nhập mới`).toBe(200);
      await old.ctx.close();
    }
  } finally {
    await api(page, 'DELETE', `/api/v1/users/${acc.id}`);
  }
  w.assertClean();
});

test('F1.7 bước 3: đặt lại mật khẩu hủy mọi phiên đang mở (401), không chỉ chặn 403', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await login(page, 'admin');
  const acc = await readyAccount(page, browser, 'rs');
  const old = await newSession(browser, acc.email, acc.pw, /\/app/);
  try {
    expect((await api(old.page, 'GET', '/api/v1/runs')).status).toBe(200);
    const reset = await api(page, 'POST', `/api/v1/users/${acc.id}/reset-password`);
    expect(reset.status).toBe(200);
    const afterReset = (await api(old.page, 'GET', '/api/v1/runs')).status;
    // Người dùng thật đăng nhập bằng mật khẩu tạm mới và đổi mật khẩu
    const real = await newSession(browser, acc.email, reset.json.temporary_password, /\/doi-mat-khau\?batbuoc=1/);
    const pw2 = `${acc.pw}2`;
    expect((await api(real.page, 'POST', '/api/v1/auth/change-password', { current_password: reset.json.temporary_password, password: pw2, password_confirmation: pw2 })).status).toBe(200);
    await real.ctx.close();
    const afterChange = (await api(old.page, 'GET', '/api/v1/runs')).status;
    expect({ afterReset, afterChange }, 'phiên mở trước khi đặt lại mật khẩu').toEqual({ afterReset: 401, afterChange: 401 });
  } finally {
    await old.ctx.close();
    await api(page, 'DELETE', `/api/v1/users/${acc.id}`);
  }
});

test('F1.3 bước 3: đổi mật khẩu hủy các phiên khác', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await login(page, 'admin');
  const acc = await readyAccount(page, browser, 'cp');
  const a = await newSession(browser, acc.email, acc.pw, /\/app/);
  const b = await newSession(browser, acc.email, acc.pw, /\/app/);
  try {
    const pw2 = `${acc.pw}3`;
    expect((await api(a.page, 'POST', '/api/v1/auth/change-password', { current_password: acc.pw, password: pw2, password_confirmation: pw2 })).status).toBe(200);
    expect((await api(b.page, 'GET', '/api/v1/runs')).status, 'phiên trên trình duyệt khác').toBe(401);
  } finally {
    await a.ctx.close();
    await b.ctx.close();
    await api(page, 'DELETE', `/api/v1/users/${acc.id}`);
  }
});

test('BUG-R2-13: tài khoản còn mật khẩu tạm không gọi unread-count, không có 403 lặp', async ({ page, browser }) => {
  test.setTimeout(60_000);
  await login(page, 'admin');
  const email = `${uniq('a2-r3-tmp')}@khdb.test`;
  const r = await api(page, 'POST', '/api/v1/users', { name: 'a2-r3 tmp', email, role: 'researcher' });
  expect(r.status).toBe(201);
  const ctx = await browser.newContext({ locale: 'vi-VN' });
  const p = await ctx.newPage();
  const w = watchPage(p);
  const unread: string[] = [];
  p.on('request', (q) => { if (q.url().includes('/api/v1/notifications')) unread.push(q.url()); });
  try {
    await loginAs(p, email, r.json.temporary_password);
    await expect(p).toHaveURL(/\/doi-mat-khau\?batbuoc=1/);
    await p.waitForTimeout(12_000);
    await p.goto('/');
    await p.waitForTimeout(6_000);
    expect(unread, 'không gọi API thông báo khi còn mật khẩu tạm').toEqual([]);
    w.assertClean();
  } finally {
    await ctx.close();
    await api(page, 'DELETE', `/api/v1/users/${r.json.user.id}`);
  }
});
