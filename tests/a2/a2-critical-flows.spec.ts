import { type Page } from '@playwright/test';
import { expect, login, logout, test, uniq, watchPage } from '../e2e/helpers';

// Agent A2 - luồng sống còn chưa có E2E: F1.7→F1.3 bắt buộc đổi mật khẩu, F1.5 đổi vai trò (KT-TH-05), F4.8 công bố/hủy công bố/thay bản,
// F4.7 xóa lần chạy của mình, KT-E2E-01 đăng xuất ở /app. Vùng Khánh Hòa id 36. Dữ liệu tạo ra mang tiền tố a2-.
const REGION = 36;
// Vòng 2: BUG-R1-04 (Leaflet clearRect) đã sửa ở Frontend 2fa3798, bỏ ngoại lệ: mọi lỗi Console đều tính.
const KNOWN: RegExp[] = [];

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
  await expect(page).not.toHaveURL(/\/dang-nhap/);
}

async function createUser(page: Page, role: 'viewer' | 'researcher', email: string): Promise<string> {
  await page.goto('/app/quan-tri/tai-khoan');
  await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
  const form = page.getByRole('dialog', { name: 'Thêm tài khoản' });
  await form.getByLabel('Họ tên').fill(`a2 ${role}`);
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Vai trò (F1.5)').selectOption(role);
  await page.getByRole('button', { name: 'Lưu' }).click();
  // Vòng 2: hộp thoại có thêm dòng "Email đăng nhập" cũng dùng .mono (Frontend d49c9d0), chọn đúng ô mật khẩu.
  const temp = (await page.getByRole('dialog', { name: 'Mật khẩu tạm' }).locator('.section-band.mono').textContent())!.trim();
  await page.getByRole('button', { name: 'Đã ghi lại' }).click();
  return temp;
}

test('F1.7 → F1.3: tài khoản có mật khẩu tạm bị buộc đổi trước khi vào /app, đổi xong đăng nhập lại bằng mật khẩu mới', async ({ page }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'admin');
  const email = `${uniq('a2-pw')}@khdb.test`;
  const temp = await createUser(page, 'researcher', email);
  await logout(page);

  await loginAs(page, email, temp);
  await expect(page).toHaveURL(/\/doi-mat-khau\?batbuoc=1/);
  await page.goto('/app/lan-chay');
  await expect(page).toHaveURL(/\/doi-mat-khau\?batbuoc=1/);

  const fresh = `A2-moi-${Date.now().toString(36)}!`;
  await page.getByLabel('Mật khẩu tạm').fill(temp);
  await page.getByLabel(/^Mật khẩu mới/).fill(fresh);
  await page.getByLabel('Nhập lại mật khẩu mới').fill(fresh);
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page).toHaveURL(/\/dang-nhap$/);

  await loginAs(page, email, fresh);
  await expect(page).toHaveURL(/\/app\/chay/);
  w.assertClean();
});

test('F1.5 + KT-TH-05: đổi vai trò chỉ gửi trường đã đổi (không gửi is_active), vai trò mới được lưu', async ({ page }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'admin');
  const email = `${uniq('a2-role')}@khdb.test`;
  await createUser(page, 'viewer', email);
  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  await page.getByRole('row').filter({ hasText: email }).getByRole('button', { name: /^Sửa / }).click();
  const form = page.getByRole('dialog', { name: 'Sửa tài khoản' });
  await form.getByLabel('Vai trò (F1.5)').selectOption('researcher');
  const req = page.waitForRequest((r) => r.method() === 'PATCH' && /\/api\/v1\/users\/\d+$/.test(r.url()));
  const res = page.waitForResponse((r) => r.request().method() === 'PATCH' && /\/api\/v1\/users\/\d+$/.test(r.url()));
  await page.getByRole('button', { name: 'Lưu' }).click();
  expect((await req).postDataJSON()).toEqual({ role: 'researcher' });
  expect((await (await res).json()).role).toBe('researcher');
  w.assertClean();
});

test('F4.8: công bố lần chạy chưa có bản công bố → khách thấy; hủy công bố → khách không thấy', async ({ page, browser }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'admin');
  await page.evaluate((r) => localStorage.setItem('khdb-region', String(r)), REGION);
  const pub = (await api(page, 'GET', `/api/v1/public/regions/${REGION}/months`)).json.published as Record<string, string[]>;
  let run: { id: number; method: string; month: string } | undefined;
  for (const m of ['network_adaptive', 'spatial', 'network', 'baseline']) {
    const runs = (await api(page, 'GET', `/api/v1/runs?region_id=${REGION}&method=${m}&status=done&published=0&per_page=100`)).json.data as { id: number; method: string; month: string }[];
    run ??= runs.find((r) => !(pub[r.method] ?? []).includes(r.month));
  }
  expect(run, 'cần một lần chạy xong mà (thuật toán, tháng) chưa có bản công bố').toBeTruthy();
  const guest = await browser.newContext();
  const clusters = `/api/v1/public/regions/${REGION}/clusters?month=${run!.month}&method=${run!.method}`;
  try {
    await page.goto('/app/quan-tri/cong-bo');
    await page.getByLabel('Tháng').selectOption(run!.month);
    await page.getByLabel('Thuật toán').selectOption(run!.method);
    const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: `#${run!.id}`, exact: true }) });
    await row.getByRole('button', { name: 'Công bố' }).click();
    await expect(row.getByText('Đang công bố')).toBeVisible();
    const seen = await guest.request.get(clusters);
    expect(seen.status()).toBe(200);
    expect((await seen.json()).run.id).toBe(run!.id);

    await row.getByRole('button', { name: 'Hủy công bố' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Hủy công bố' }).click();
    await expect(row.getByText('Chưa')).toBeVisible();
    expect((await guest.request.get(clusters)).status()).toBe(404);
  } finally {
    await api(page, 'DELETE', `/api/v1/runs/${run!.id}/publish`);
    await guest.close();
  }
  w.assertClean();
});

test('F4.8: công bố bản mới cho (thuật toán, tháng) đã có bản công bố phải xác nhận thay, bản cũ bị ẩn', async ({ page, browser }) => {
  const w = watchPage(page, [...KNOWN, /409 POST .*\/publish/, /status of 409/]);
  await login(page, 'admin');
  await page.evaluate((r) => localStorage.setItem('khdb-region', String(r)), REGION);
  const pub = (await api(page, 'GET', `/api/v1/public/regions/${REGION}/months`)).json.published as Record<string, string[]>;
  const runs = (await api(page, 'GET', `/api/v1/runs?region_id=${REGION}&method=baseline&status=done&published=0&per_page=100`)).json.data as { id: number; month: string }[];
  const candidate = runs.find((r) => (pub.baseline ?? []).includes(r.month));
  expect(candidate, 'cần một lần chạy baseline chưa công bố cho tháng đã có bản công bố').toBeTruthy();
  const month = candidate!.month;
  const guest = await browser.newContext();
  const clusters = `/api/v1/public/regions/${REGION}/clusters?month=${month}&method=baseline`;
  const oldId = (await (await guest.request.get(clusters)).json()).run.id as number;
  try {
    await page.goto('/app/quan-tri/cong-bo');
    await page.getByLabel('Tháng').selectOption(month);
    await page.getByLabel('Thuật toán').selectOption('baseline');
    const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: `#${candidate!.id}`, exact: true }) });
    await row.getByRole('button', { name: 'Công bố' }).click();
    const dlg = page.getByRole('dialog', { name: 'Thay bản công bố?' });
    await expect(dlg).toContainText(`#${oldId}`);
    await dlg.getByRole('button', { name: 'Thay bản công bố' }).click();
    await expect(row.getByText('Đang công bố')).toBeVisible();
    expect((await (await guest.request.get(clusters)).json()).run.id).toBe(candidate!.id);
  } finally {
    const restore = await api(page, 'POST', `/api/v1/runs/${oldId}/publish`, { confirm: true });
    expect(restore.status, 'khôi phục bản công bố cũ').toBe(200);
    await guest.close();
  }
  w.assertClean();
});

test('F4.7: nhà nghiên cứu xóa lần chạy của chính mình từ trang chi tiết', async ({ page }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'researcher');
  await page.evaluate((r) => localStorage.setItem('khdb-region', String(r)), REGION);
  const versions = (await api(page, 'GET', `/api/v1/regions/${REGION}/dataset-versions`)).json as { id: number; is_active: boolean }[];
  const eps = Number((0.3 + (Date.now() % 9973) / 1e6).toFixed(6));
  const created = await api(page, 'POST', '/api/v1/runs', { dataset_version_id: versions.find((v) => v.is_active)!.id, method: 'baseline', month: '2023-07', eps, min_pts: 7 });
  expect(created.status).toBe(202);
  const id = created.json.id as number;
  await expect.poll(async () => (await api(page, 'GET', `/api/v1/runs/${id}`)).json.status, { timeout: 30_000 }).toBe('done');

  await page.goto(`/app/lan-chay/${id}`);
  await page.getByRole('button', { name: 'Xóa', exact: true }).click();
  await page.getByRole('dialog', { name: `Xóa lần chạy #${id}?` }).getByRole('button', { name: 'Xóa' }).click();
  await expect(page).toHaveURL(/\/app\/lan-chay$/);
  // Kiểm qua page.request (không qua trang) để 404 cố ý này không ghi vào Console của trang.
  expect((await page.request.get(`/api/v1/runs/${id}`, { headers: { Accept: 'application/json', Referer: 'http://localhost:8888/' } })).status()).toBe(404);
  w.assertClean();
});

test('F4.7 IDOR giao diện: lần chạy của người khác không có nút Xóa', async ({ page }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'researcher');
  const me = (await api(page, 'GET', '/api/v1/auth/me')).json.id as number;
  let other: { id: number; user_id: number } | undefined;
  for (let p = 1; p <= 6 && !other; p++) {
    const runs = (await api(page, 'GET', `/api/v1/runs?status=done&per_page=100&page=${p}`)).json.data as { id: number; user_id: number }[];
    other = runs.find((r) => r.user_id !== me);
  }
  expect(other, 'cần một lần chạy của người khác').toBeTruthy();
  await page.goto(`/app/lan-chay/${other!.id}`);
  await expect(page.getByRole('link', { name: 'Chạy lại' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toHaveCount(0);
  w.assertClean();
});

test('KT-E2E-01: đăng xuất ở trang /app về trang chủ, người đăng nhập sau không bị đưa tới trang của người trước', async ({ page }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'researcher');
  await page.goto('/app/lan-chay');
  await logout(page);
  await expect(page).toHaveURL(/\/$/);
  await login(page, 'viewer');
  await expect(page).toHaveURL(/\/$/);
  w.assertClean();
});

test('F1.2: đăng xuất từ trang /app hủy phiên trên máy chủ (session trả authenticated=false)', async ({ page }) => {
  const w = watchPage(page, KNOWN);
  await login(page, 'admin');
  await page.goto('/app/quan-tri/tai-khoan');
  const out = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/logout'));
  await logout(page);
  expect((await out).status()).toBe(200);
  const s = await page.request.get('/api/v1/auth/session', { headers: { Accept: 'application/json', Referer: 'http://localhost:8888/' } });
  expect((await s.json()).authenticated).toBe(false);
  w.assertClean();
});
