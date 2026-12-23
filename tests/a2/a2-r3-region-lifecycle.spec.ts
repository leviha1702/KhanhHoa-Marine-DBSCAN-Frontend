import { type APIRequestContext, type Browser, type Page, request as pwRequest } from '@playwright/test';
import { expect, login, test, uniq, watchPage } from '../e2e/helpers';

// Agent A2 vòng 3 - BUG-R2-26 (vùng chưa công bố), N13 form khai báo vùng, BUG-R2-15 gửi trùng song song, N11 xóa mềm vùng, N12 xóa lô/mạng lưới.
// Dữ liệu tạo ra mang tiền tố a2-r3; cuối test xóa lần chạy, lô, mạng lưới phụ và xóa mềm vùng (không có API xóa cứng vùng).

type Res = { status: number; json: any };

/** Gọi API từ trong trang (cùng origin, cookie phiên + X-XSRF-TOKEN như giao diện). */
async function api(page: Page, method: string, url: string, body?: unknown): Promise<Res> {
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

/** Gửi n request giống nhau cùng lúc từ trong trang. */
async function apiBurst(page: Page, n: number, method: string, url: string, body?: unknown): Promise<Res[]> {
  return page.evaluate(async ({ n, method, url, body }) => {
    const xsrf = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '');
    const one = () => fetch(url, {
      method, credentials: 'include',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(body),
    }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
    return Promise.all(Array.from({ length: n }, one));
  }, { n, method, url, body });
}

async function poll<T>(fn: () => Promise<T>, ok: (v: T) => boolean, what: string, ms = 60_000): Promise<T> {
  const end = Date.now() + ms;
  let v = await fn();
  while (!ok(v)) {
    if (Date.now() > end) throw new Error(`Hết giờ chờ: ${what} (${JSON.stringify(v).slice(0, 300)})`);
    await new Promise((r) => setTimeout(r, 1000));
    v = await fn();
  }
  return v;
}

/** CSV 3×3 ô ngoài khơi (12.0-12.17°N, 110.0-110.17°E), 2 tháng; ô (1,1) là đất (trống). */
function seaCsv(): Buffer {
  const lines = ['time,row,col,latitude,longitude,thetao,so,uo,vo'];
  ['2024-01', '2024-02'].forEach((m, mi) => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const lat = (12 + r / 12).toFixed(4);
      const lon = (110 + c / 12).toFixed(4);
      lines.push(r === 1 && c === 1 ? `${m},${r},${c},${lat},${lon},,,,` : `${m},${r},${c},${lat},${lon},${(26 + r + mi * 0.5).toFixed(2)},${(33 + c / 10).toFixed(2)},0.1,-0.1`);
    }
  });
  return Buffer.from(`${lines.join('\n')}\n`);
}

const PUBLIC_RAW = (id: number, cell: number) => [
  `/api/v1/public/regions/${id}/grid`, `/api/v1/public/regions/${id}/months`,
  `/api/v1/public/regions/${id}/values?month=2024-02`, `/api/v1/public/regions/${id}/cells/${cell}?month=2024-02`,
];

async function guestStatuses(guest: APIRequestContext, id: number, cell: number) {
  const out: Record<string, number> = {};
  for (const u of PUBLIC_RAW(id, cell)) out[u.replace(/.*regions\/\d+\//, '')] = (await guest.get(u)).status();
  const list = await (await guest.get('/api/v1/public/regions')).json();
  return { raw: out, listed: (list as { id: number }[]).some((r) => r.id === id) };
}

async function rolePage(browser: Browser, role: 'researcher' | 'viewer' | 'admin', next?: string) {
  const ctx = await browser.newContext({ locale: 'vi-VN' });
  const page = await ctx.newPage();
  await page.route(/tile\.openstreetmap\.org|server\.arcgisonline\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
  await login(page, role, next);
  return { ctx, page };
}

test('N13 form Khai báo vùng: bản đồ, nút Vẽ khung, 4 góc kéo được; khung trên đất bị chặn kể cả khi gõ tọa độ', async ({ page }) => {
  const w = watchPage(page);
  let posted = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/v1\/regions$/.test(r.url())) posted++; });
  await login(page, 'admin', '/app/quan-tri/vung');
  await page.getByRole('button', { name: 'Khai báo vùng' }).click();
  const dlg = page.getByRole('dialog', { name: 'Khai báo vùng nghiên cứu' });
  await expect(dlg.getByRole('region', { name: 'Xem trước khung vùng trên bản đồ' })).toBeVisible();
  await expect(dlg.locator('.bbox-handle')).toHaveCount(4);
  const draw = dlg.getByRole('button', { name: 'Vẽ khung trên bản đồ' });
  await draw.click();
  await expect(dlg.getByRole('button', { name: 'Hủy vẽ khung' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeVisible(); // Esc hủy vẽ, không đóng hộp thoại
  await expect(draw).toBeVisible();

  // Kéo góc: một trong 4 góc đổi được tọa độ khung
  const coords = dlg.getByRole('group', { name: /Tọa độ khung vùng/ });
  const before = await Promise.all(['Vĩ độ min (°N)', 'Vĩ độ max (°N)', 'Kinh độ min (°E)', 'Kinh độ max (°E)'].map((l) => coords.getByLabel(l).inputValue()));
  const h = dlg.locator('.bbox-handle').nth(2);
  const box = (await h.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 25, box.y + box.height / 2 + 25, { steps: 8 });
  await page.mouse.up();
  const after = await Promise.all(['Vĩ độ min (°N)', 'Vĩ độ max (°N)', 'Kinh độ min (°E)', 'Kinh độ max (°E)'].map((l) => coords.getByLabel(l).inputValue()));
  expect(after, 'kéo góc phải đổi tọa độ').not.toEqual(before);

  // Gõ tọa độ khung nằm trên đất liền (Tây Nguyên) → chặn, không gửi request
  await dlg.getByLabel('Tên vùng').fill(uniq('a2-r3-dat'));
  await coords.getByLabel('Vĩ độ min (°N)').fill('12.5');
  await coords.getByLabel('Vĩ độ max (°N)').fill('13');
  await coords.getByLabel('Kinh độ min (°E)').fill('107.9167');
  await coords.getByLabel('Kinh độ max (°E)').fill('108.4167');
  await dlg.getByRole('button', { name: 'Xác nhận và lưu' }).or(page.getByRole('button', { name: 'Xác nhận và lưu' })).first().click();
  await expect(dlg.locator('.alert').filter({ hasText: 'Khung chủ yếu là đất liền' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(posted, 'khung trên đất không được gửi POST /regions').toBe(0);
  await page.getByRole('button', { name: 'Hủy' }).click();
  w.assertClean();
});

test('N13 nghi vấn: gõ tọa độ đất liền rồi lưu ngay khi mặt nạ đất liền chưa tải xong', async ({ page }) => {
  const w = watchPage(page);
  const created: number[] = [];
  page.on('response', async (r) => { if (r.request().method() === 'POST' && /\/api\/v1\/regions$/.test(r.url()) && r.status() === 201) created.push((await r.json()).id); });
  await login(page, 'admin', '/app/quan-tri/vung');
  // Làm chậm tệp mặt nạ đất liền (chunk land-bien-dong) 8 giây
  await page.route(/land-bien-dong/, async (r) => { await new Promise((x) => setTimeout(x, 8000)); await r.continue(); });
  await page.getByRole('button', { name: 'Khai báo vùng' }).click();
  const dlg = page.getByRole('dialog', { name: 'Khai báo vùng nghiên cứu' });
  const name = uniq('a2-r3-dat-nhanh');
  await dlg.getByLabel('Tên vùng').fill(name);
  const coords = dlg.getByRole('group', { name: /Tọa độ khung vùng/ });
  await coords.getByLabel('Vĩ độ min (°N)').fill('12.5');
  await coords.getByLabel('Vĩ độ max (°N)').fill('13');
  await coords.getByLabel('Kinh độ min (°E)').fill('107.9167');
  await coords.getByLabel('Kinh độ max (°E)').fill('108.4167');
  await page.getByRole('button', { name: 'Xác nhận và lưu' }).click();
  await page.waitForTimeout(1500);
  try {
    expect(created, 'khung trên đất được lưu khi mặt nạ chưa tải').toEqual([]);
  } finally {
    for (const id of created) await api(page, 'DELETE', `/api/v1/regions/${id}`, { name });
  }
  w.assertClean();
});

test('BUG-R2-26 + N11 + N12 + BUG-R2-15: vùng mới → nhập CSV → chạy → công bố lần đầu → hủy công bố; gửi trùng song song; xóa', async ({ page, browser }) => {
  test.setTimeout(420_000);
  const w = watchPage(page);
  await login(page, 'admin', '/app/quan-tri/vung');
  const name = uniq('a2-r3-vung');

  // F2.1 qua giao diện: khung ngoài khơi (biển) được nhận
  await page.getByRole('button', { name: 'Khai báo vùng' }).click();
  const dlg = page.getByRole('dialog', { name: 'Khai báo vùng nghiên cứu' });
  await dlg.getByLabel('Tên vùng').fill(name);
  const coords = dlg.getByRole('group', { name: /Tọa độ khung vùng/ });
  await coords.getByLabel('Vĩ độ min (°N)').fill('12');
  await coords.getByLabel('Vĩ độ max (°N)').fill('12.25');
  await coords.getByLabel('Kinh độ min (°E)').fill('110');
  await coords.getByLabel('Kinh độ max (°E)').fill('110.25');
  await page.getByRole('button', { name: 'Xác nhận và lưu' }).click();
  await expect(page.getByText('Đã tạo vùng')).toBeVisible();
  const region = ((await api(page, 'GET', '/api/v1/regions')).json as { id: number; name: string }[]).find((r) => r.name === name)!;
  expect(region, 'vùng vừa tạo').toBeTruthy();
  const id = region.id;
  const guestCtx = await pwRequest.newContext({ baseURL: page.url().replace(/(https?:\/\/[^/]+).*/, '$1') });
  const researcher = await rolePage(browser, 'researcher');
  // 409 POST /batches là kết quả mong đợi của bước gửi lô trùng song song
  const rw = watchPage(researcher.page, [/409 POST .*\/api\/v1\/batches/, /status of 409/]);
  const viewer = await rolePage(browser, 'viewer');
  const runIds: number[] = [];
  const extraNetworks: number[] = [];
  let batchId: number | null = null;
  const dupBatches: number[] = [];
  try {
    await test.step('F2.3 nhập CSV qua giao diện, N9 tự dựng mạng lưới', async () => {
      await page.getByRole('button', { name, exact: true }).click();
      await page.getByLabel('Chọn tệp CSV hoặc NetCDF').setInputFiles({ name: 'a2-r3-bien.csv', mimeType: 'text/csv', buffer: seaCsv() });
      const pv = page.getByRole('dialog', { name: /Kiểm tra tệp/ });
      await expect(pv.locator('.stat').filter({ hasText: 'Số ô biển' })).toContainText('8');
      await pv.getByRole('button', { name: 'Xác nhận nhập' }).click();
      await poll(() => api(page, 'GET', `/api/v1/regions/${id}/dataset-versions`), (r) => r.json?.[0]?.status === 'ready' && r.json?.[0]?.is_active, 'nhập xong');
      await poll(() => api(page, 'GET', `/api/v1/regions/${id}/networks`), (r) => r.json?.some?.((n: any) => n.status === 'ready'), 'mạng lưới tự dựng');
    });
    const version = (await api(page, 'GET', `/api/v1/regions/${id}/dataset-versions`)).json[0].id as number;
    const grid = await api(researcher.page, 'GET', `/api/v1/regions/${id}/grid`);
    expect(grid.status, 'nhà nghiên cứu đọc lưới vùng chưa công bố').toBe(200);
    const cell = grid.json.cells[0][0] as number;

    await test.step('BUG-R2-26: khách 404, không thấy vùng; người xem 403 ở route khu làm việc', async () => {
      expect(await guestStatuses(guestCtx, id, cell)).toEqual({ raw: { grid: 404, months: 404, 'values?month=2024-02': 404, [`cells/${cell}?month=2024-02`]: 404 }, listed: false });
      for (const u of ['grid', 'months', 'values?month=2024-02', `cells/${cell}?month=2024-02`]) {
        expect((await api(viewer.page, 'GET', `/api/v1/regions/${id}/${u}`)).status, `viewer ${u}`).toBe(403);
      }
    });

    await test.step('BUG-R2-26: nhà nghiên cứu làm việc với vùng chưa công bố qua giao diện (Dữ liệu, Mạng lưới, Lần chạy, Lô), 0 lỗi', async () => {
      const rp = researcher.page;
      await rp.goto('/app/du-lieu');
      await rp.getByLabel('Vùng làm việc').selectOption({ label: name });
      await expect(rp.locator('.stat').filter({ hasText: 'Số ô hợp lệ' })).toContainText('8');
      await rp.goto('/app/mang-luoi');
      await expect(rp.getByRole('region', { name: /Bản đồ mạng lưới/ })).toBeVisible();
      await expect(rp.getByRole('button', { name: /^Xóa mạng lưới/ }), 'nhà nghiên cứu không có nút xóa mạng lưới').toHaveCount(0);
      await rp.goto('/app/lan-chay');
      await expect(rp.getByText(`Vùng ${name} chưa có lần chạy nào`)).toBeVisible();
      await rp.goto('/app/lo');
      await expect(rp.getByRole('heading', { name: /Chạy hàng loạt/ })).toBeVisible();
    });

    await test.step('BUG-R2-15: 5 POST /runs cùng tham số song song → 1 lần chạy', async () => {
      const body = { dataset_version_id: version, method: 'baseline', month: '2024-02', eps: 0.61, min_pts: 2 };
      const res = await apiBurst(researcher.page, 5, 'POST', '/api/v1/runs', body);
      expect.soft(res.map((r) => r.status).sort(), JSON.stringify(res.map((r) => [r.status, r.json?.id]))).toEqual([200, 200, 200, 200, 202].sort());
      const ids = [...new Set(res.map((r) => r.json.id))];
      runIds.push(...ids);
      const exist: Record<number, number> = {};
      for (const i of ids) exist[i] = (await api(researcher.page, 'GET', `/api/v1/runs/${i}`)).status;
      expect.soft(ids, `cùng một lần chạy; trả về ${JSON.stringify(res.map((r) => [r.status, r.json.id]))}; GET /runs/{id} sau đó: ${JSON.stringify(exist)}`).toHaveLength(1);
      const main = res.find((r) => r.status === 202)!.json.id as number;
      runIds.unshift(main);
      await poll(() => api(researcher.page, 'GET', `/api/v1/runs/${main}`), (r) => r.json?.status === 'done', 'lần chạy xong');
      const list = (await api(researcher.page, 'GET', '/api/v1/runs?per_page=50')).json.data as any[];
      expect.soft(list.filter((r) => r.dataset_version_id === version && Number(r.eps) === 0.61), 'không có lần chạy trùng trong lịch sử').toHaveLength(1);
    });

    await test.step('BUG-R2-15: 5 POST /networks cùng tham số song song → 1 mạng lưới', async () => {
      const res = await apiBurst(page, 5, 'POST', `/api/v1/regions/${id}/networks`, { connectivity: 8, h: 3 });
      const ids = [...new Set(res.map((r) => r.json?.id))];
      extraNetworks.push(...ids);
      expect.soft(ids, JSON.stringify(res.map((r) => [r.status, r.json?.id]))).toHaveLength(1);
      await poll(() => api(page, 'GET', `/api/v1/regions/${id}/networks`), (r) => r.json.every((n: any) => n.status !== 'building'), 'dựng xong');
    });

    await test.step('BUG-R2-15: 3 POST /batches song song → 1 lô, còn lại 409', async () => {
      const body = { dataset_version_id: version, methods: ['baseline', 'spatial'], month_from: '2024-01', month_to: '2024-02', eps: 0.62, min_pts: 2, w_t: 1, w_s: 1, w_x: 0 };
      const res = await apiBurst(researcher.page, 3, 'POST', '/api/v1/batches', body);
      expect.soft(res.map((r) => r.status).sort(), JSON.stringify(res.map((r) => [r.status, r.json?.id ?? r.json?.message]))).toEqual([202, 409, 409]);
      batchId = res.find((r) => r.status === 202)?.json.id ?? null;
      dupBatches.push(...res.filter((r) => r.status === 202).slice(1).map((r) => r.json.id as number));
      if (batchId) await poll(() => api(researcher.page, 'GET', `/api/v1/batches/${batchId}`), (r) => !['queued', 'running'].includes(r.json?.status), 'lô xong', 120_000);
    });

    await test.step('Công bố lần đầu → bản đồ công khai hiện vùng → hủy công bố → công khai 404', async () => {
      expect((await api(page, 'POST', `/api/v1/runs/${runIds[0]}/publish`)).status).toBe(200);
      const pub = await guestStatuses(guestCtx, id, cell);
      expect(pub).toEqual({ raw: { grid: 200, months: 200, 'values?month=2024-02': 200, [`cells/${cell}?month=2024-02`]: 200 }, listed: true });
      const g = await browser.newContext({ locale: 'vi-VN' });
      const gp = await g.newPage();
      await gp.route(/tile\.openstreetmap\.org|server\.arcgisonline\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(0) }));
      // Bản đồ công khai mặc định mở lớp cụm DBSCAN cải tiến; vùng chỉ có bản công bố baseline → clusters 404 là cách API báo "chưa công bố" (ghi nghi vấn ở báo cáo)
      const gw = watchPage(gp, [/404 GET .*\/public\/regions\/\d+\/clusters\?month=2024-02&method=(network|network_adaptive|spatial)/, /status of 404/]);
      await gp.goto(`/?region=${id}`);
      await expect(gp.getByLabel('Vùng biển')).toHaveValue(String(id));
      await expect(gp.locator('.map-title .sub')).toContainText(name);
      gw.assertClean();
      expect((await api(page, 'DELETE', `/api/v1/runs/${runIds[0]}/publish`)).status).toBe(200);
      expect(await guestStatuses(guestCtx, id, cell)).toEqual({ raw: { grid: 404, months: 404, 'values?month=2024-02': 404, [`cells/${cell}?month=2024-02`]: 404 }, listed: false });
      await gp.goto(`/?region=${id}`);
      await expect(gp.getByLabel('Vùng biển').locator(`option[value="${id}"]`)).toHaveCount(0);
      await g.close();
    });

    await test.step('N12 qua giao diện: xóa lô ở trang Lô (chủ lô), xóa mạng lưới phụ ở trang Mạng lưới (quản trị)', async () => {
      const rp = researcher.page;
      await rp.goto('/app/lo');
      await rp.getByRole('button', { name: `Xóa lô ${batchId}` }).click();
      await rp.getByRole('dialog', { name: `Xóa lô #${batchId}?` }).getByRole('button', { name: 'Xóa lô' }).click();
      await expect(rp.getByText(`Đã xóa lô #${batchId}`)).toBeVisible();
      expect((await rp.request.get(`/api/v1/batches/${batchId}`, { headers: { Accept: 'application/json', Referer: 'http://localhost:8888/' } })).status()).toBe(404);
      batchId = null;
      await page.goto('/app/mang-luoi');
      await page.getByLabel('Vùng làm việc').selectOption({ label: name });
      await page.getByRole('button', { name: `Xóa mạng lưới ${extraNetworks[0]}` }).click();
      await page.getByRole('dialog', { name: `Xóa mạng lưới #${extraNetworks[0]}?` }).getByRole('button', { name: 'Xóa mạng lưới' }).click();
      // Kiểm qua page.request (không qua trang) để 404 cố ý này không ghi vào Console của trang
      await poll(async () => (await page.request.get(`/api/v1/networks/${extraNetworks[0]}`, { headers: { Accept: 'application/json', Referer: 'http://localhost:8888/' } })).status(), (s) => s === 404, 'mạng lưới bị xóa', 10_000);
      extraNetworks.shift();
    });
  } finally {
    for (const r of [...new Set(runIds)]) await api(researcher.page, 'DELETE', `/api/v1/runs/${r}`).catch(() => null);
    for (const b of [batchId, ...dupBatches]) if (b) {
      await poll(() => api(researcher.page, 'GET', `/api/v1/batches/${b}`), (r) => r.status === 404 || !['queued', 'running'].includes(r.json?.status), 'lô xong', 60_000).catch(() => null);
      await api(researcher.page, 'DELETE', `/api/v1/batches/${b}`).catch(() => null);
    }
    for (const n of extraNetworks) await api(page, 'DELETE', `/api/v1/networks/${n}`).catch(() => null);
  }

  await test.step('N11 qua giao diện: gõ đúng tên mới bật nút Xóa vùng, lọc Đã xóa, Khôi phục, xóa lại để dọn', async () => {
    await page.goto('/app/quan-tri/vung');
    await page.getByRole('button', { name: `Xóa vùng ${name}` }).click();
    const del = page.getByRole('dialog', { name: `Xóa vùng ${name}?` });
    const btn = del.getByRole('button', { name: 'Xóa vùng' }).or(page.getByRole('button', { name: 'Xóa vùng', exact: true })).last();
    await expect(btn).toBeDisabled();
    await del.getByLabel(`Gõ "${name}" để xác nhận`).fill(name.toUpperCase());
    await expect(btn).toBeDisabled();
    await del.getByLabel(`Gõ "${name}" để xác nhận`).fill(name);
    await btn.click();
    await expect(page.getByText(`Đã xóa vùng ${name}`)).toBeVisible();
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    expect((await api(researcher.page, 'GET', '/api/v1/regions')).json.some((r: any) => r.id === id), 'nhà nghiên cứu không còn thấy vùng').toBe(false);
    await page.getByLabel('Hiển thị').selectOption('deleted');
    const row = page.getByRole('row').filter({ hasText: name });
    await row.getByRole('button', { name: 'Khôi phục' }).click();
    await expect(page.getByText(`Đã khôi phục vùng ${name}`)).toBeVisible();
    expect((await api(page, 'DELETE', `/api/v1/regions/${id}`, { name })).status, 'xóa lại để dọn').toBe(204);
  });
  w.assertClean();
  rw.assertClean();
  await guestCtx.dispose();
  await researcher.ctx.close();
  await viewer.ctx.close();
});

test('N12 qua giao diện: quản trị xóa phản hồi; nhà nghiên cứu không vào được trang Phản hồi', async ({ page, browser }) => {
  const w = watchPage(page);
  const content = `${uniq('a2-r3-phan-hoi')} nội dung thử xóa`;
  const guest = await pwRequest.newContext({ baseURL: 'http://localhost:8888' });
  const fb = await guest.post('/api/v1/feedbacks', { multipart: { type: 'idea', content } });
  expect(fb.status(), await fb.text()).toBeLessThan(300);
  await guest.dispose();
  await login(page, 'admin', '/app/quan-tri/phan-hoi');
  const row = page.getByRole('row').filter({ hasText: content });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /^Xóa phản hồi #/ }).click();
  await page.getByRole('dialog', { name: /^Xóa phản hồi #/ }).getByRole('button', { name: 'Xóa phản hồi' }).click();
  await expect(page.getByRole('row').filter({ hasText: content })).toHaveCount(0);
  w.assertClean();
  const r = await rolePage(browser, 'researcher', '/app/quan-tri/phan-hoi');
  await expect(r.page).toHaveURL(/khong-co-quyen|\/app(?!\/quan-tri)/);
  await r.ctx.close();
});
