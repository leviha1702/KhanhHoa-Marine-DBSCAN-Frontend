import { readFileSync } from 'node:fs';
import { test, expect, type Page, type Browser } from '@playwright/test';
import { AXE_JS, offlineTiles, settle, stateFor, watch, type Role } from './a3-helpers';
import { SCREENS } from './screens';

// A3 vòng 3 - màn hình mới/đổi từ phiên khác (N11 bộ lọc Đã xóa, N12 nút xóa, N13 vẽ khung vùng)
// và kiểm lại các lỗi trình duyệt của vòng 2 (BUG-R2-05, R2-07, R2-13, R2-20). Không xóa/công bố thật:
// hộp thoại xác nhận chỉ mở rồi đóng bằng Esc; công bố được chặn bằng page.route trả 409 giả.

async function open(browser: Browser, role: Role, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ storageState: stateFor(role), viewport, locale: 'vi-VN', baseURL: 'http://localhost:8090' });
  const page = await ctx.newPage();
  await offlineTiles(page);
  return { ctx, page };
}

async function axeSC(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(readFileSync(AXE_JS, 'utf8'));
  return page.evaluate(async () => {
    // @ts-expect-error axe nạp qua evaluate
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return (r.violations as { id: string; impact: string; nodes: { target: string[] }[] }[])
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

const noHScroll = (page: Page) => page.evaluate(() => {
  const d = document.scrollingElement!;
  const dlg = document.querySelector<HTMLElement>('[role=dialog]');
  const over = dlg ? [...dlg.querySelectorAll<HTMLElement>('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth > 0).length : 0;
  return { sw: d.scrollWidth, cw: d.clientWidth, dlgSw: dlg?.scrollWidth ?? 0, dlgCw: dlg?.clientWidth ?? 0, dlgRight: dlg ? Math.round(dlg.getBoundingClientRect().right) : 0, over };
});

const SIG = `(e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor, c.color, c.textDecorationLine].join('|'); }`;
/** Focus nhìn thấy: kiểu dáng lúc focus khác lúc không focus (viền, bóng, màu nền/chữ/viền), như screens.gate.ts. */
// Chuỗi biểu thức (không dùng new Function: CSP chặn eval trong trang; Runtime.evaluate qua DevTools thì không bị chặn).
const focusVisible = (page: Page): Promise<boolean> => page.evaluate(`(() => {
  const sig = ${SIG};
  const el = document.activeElement;
  const on = sig(el); el.blur(); const off = sig(el); el.focus();
  return on !== off;
})()`);
const freeze = (page: Page) => page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
/** Đưa focus tới phần tử bằng bàn phím (Shift+Tab rồi Tab) để :focus-visible áp dụng như người dùng thật. */
async function kbFocus(page: Page, loc: ReturnType<Page['locator']>) {
  await loc.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(loc).toBeFocused();
}

// ---------- N13 Khai báo vùng: bản đồ vẽ khung ----------
for (const width of [1280, 360]) {
  test(`N13 Khai báo vùng ${width}px: bản đồ, nút Vẽ khung, 4 góc, aria-live; axe, không cuộn ngang, Console sạch`, async ({ browser }) => {
    const { ctx, page } = await open(browser, 'admin', { width, height: 800 });
    const w = watch(page);
    await page.goto('/app/quan-tri/vung');
    await settle(page);
    await page.getByRole('button', { name: 'Khai báo vùng', exact: true }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    const map = dlg.getByRole('region', { name: 'Xem trước khung vùng trên bản đồ' });
    await expect(map).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Vẽ khung trên bản đồ' })).toBeVisible();
    await expect(dlg.locator('.bbox-handle')).toHaveCount(4);
    const live = dlg.locator('p[aria-live="polite"]').filter({ hasText: /ô lưới/ });
    await expect(live).toContainText('Khung:');
    await settle(page);
    const m = await noHScroll(page);
    const mapBox = await map.boundingBox();
    test.info().annotations.push({ type: 'n13', description: JSON.stringify({ ...m, mapW: mapBox?.width, mapH: mapBox?.height, live: await live.innerText() }) });
    expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.cw);
    expect(m.dlgRight, JSON.stringify(m)).toBeLessThanOrEqual(width);
    expect(mapBox!.x + mapBox!.width).toBeLessThanOrEqual(width);
    expect(await axeSC(page)).toEqual([]);
    w.assertClean();
    await ctx.close();
  });
}

test('N13 bàn phím: Tab tới Vẽ khung + 4 ô tọa độ, Enter bật vẽ, Esc hủy vẽ (hộp thoại còn), Esc đóng, focus về nút; gõ tọa độ cập nhật aria-live', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'admin');
  const w = watch(page);
  await page.goto('/app/quan-tri/vung');
  await settle(page);
  const opener = page.getByRole('button', { name: 'Khai báo vùng', exact: true });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.bbox-handle')).toHaveCount(4);
  await freeze(page);
  // Tab qua hộp thoại, ghi lại điều khiển nhận focus.
  const seen: string[] = [];
  const invisible: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { inDlg: !!el.closest('[role=dialog]'), label: (el.getAttribute('aria-label') || (el as HTMLInputElement).labels?.[0]?.innerText || el.innerText || el.className || el.tagName).trim().slice(0, 50) };
    });
    expect(info.inDlg, `focus ra ngoài hộp thoại ở lần Tab ${i + 1}: ${info.label}`).toBe(true);
    if (!(await focusVisible(page))) invisible.push(info.label);
    if (seen.includes(info.label) && seen.length > 3) break;
    seen.push(info.label);
  }
  const handlesFocusable = await dlg.locator('.bbox-handle').evaluateAll((hs) => hs.filter((h) => (h as HTMLElement).tabIndex >= 0).length);
  test.info().annotations.push({ type: 'tab-order', description: JSON.stringify({ seen, invisible, handlesFocusable }) });
  expect(seen.some((s) => /Vẽ khung trên bản đồ/.test(s)), JSON.stringify(seen)).toBe(true);
  for (const lbl of [/Vĩ độ min/, /Vĩ độ max/, /Kinh độ min/, /Kinh độ max/]) expect(seen.some((s) => lbl.test(s)), `${lbl} ${JSON.stringify(seen)}`).toBe(true);
  expect(invisible, 'điều khiển nhận focus mà không thấy viền focus').toEqual([]);

  // Enter bật chế độ vẽ, Esc hủy chế độ vẽ mà không đóng hộp thoại.
  const draw = dlg.getByRole('button', { name: /Vẽ khung trên bản đồ|Hủy vẽ khung/ });
  await draw.focus();
  await page.keyboard.press('Enter');
  await expect(draw).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(draw).toHaveAttribute('aria-pressed', 'false');
  await expect(dlg).toBeVisible();

  // Thay thế cho kéo chuột (WCAG 2.5.7): gõ tọa độ bằng bàn phím cập nhật khung và aria-live.
  const live = dlg.locator('p[aria-live="polite"]').filter({ hasText: /ô lưới/ });
  const latMax = dlg.getByLabel(/Vĩ độ max/);
  await latMax.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('12.5');
  await expect(live).toContainText('12,50');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  w.assertClean();
  await ctx.close();
});

test('N13 chuột: vẽ khung trên bản đồ điền tọa độ; kéo góc chỉnh khung', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'admin');
  const w = watch(page);
  await page.goto('/app/quan-tri/vung');
  await settle(page);
  await page.getByRole('button', { name: 'Khai báo vùng', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('.bbox-handle')).toHaveCount(4);
  await settle(page);
  const vals = () => Promise.all([/Vĩ độ min/, /Vĩ độ max/, /Kinh độ min/, /Kinh độ max/].map((l) => dlg.getByLabel(l).inputValue()));
  const before = await vals();
  const map = dlg.getByRole('region', { name: 'Xem trước khung vùng trên bản đồ' });
  await map.scrollIntoViewIfNeeded();
  const b = (await map.boundingBox())!;
  await dlg.getByRole('button', { name: 'Vẽ khung trên bản đồ' }).click();
  // Nửa phải bản đồ quanh Khánh Hòa là biển.
  await page.mouse.move(b.x + b.width * 0.62, b.y + b.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.75, b.y + b.height * 0.5, { steps: 5 });
  await page.mouse.move(b.x + b.width * 0.88, b.y + b.height * 0.7, { steps: 5 });
  await page.mouse.up();
  const reject = await dlg.getByRole('alert').count();
  const afterDraw = await vals();
  // Kéo góc thứ 3 (NE) ra ngoài một chút.
  const h = dlg.locator('.bbox-handle').nth(2);
  await expect(dlg.locator('.bbox-handle')).toHaveCount(4);
  const hb = (await h.boundingBox())!;
  await page.mouse.move(hb.x + 7, hb.y + 7);
  await page.mouse.down();
  await page.mouse.move(hb.x + 30, hb.y - 20, { steps: 6 });
  await page.mouse.up();
  const afterDrag = await vals();
  test.info().annotations.push({ type: 'n13-mouse', description: JSON.stringify({ before, afterDraw, afterDrag, reject }) });
  expect(reject > 0 || afterDraw.join() !== before.join(), 'vẽ khung không đổi tọa độ cũng không báo').toBe(true);
  expect(afterDrag.join(), 'kéo góc không đổi tọa độ').not.toBe(afterDraw.join());
  await page.keyboard.press('Escape');
  w.assertClean();
  await ctx.close();
});

// ---------- N11 bộ lọc Đã xóa ở /app/quan-tri/vung ----------
for (const width of [1280, 360]) {
  test(`N11 bộ lọc Đã xóa ${width}px: chọn bằng bàn phím, axe, không cuộn ngang, Console sạch`, async ({ browser }) => {
    const { ctx, page } = await open(browser, 'admin', { width, height: 800 });
    const w = watch(page);
    await page.goto('/app/quan-tri/vung');
    await settle(page);
    const sel = page.getByLabel('Hiển thị');
    await freeze(page);
    await kbFocus(page, sel);
    expect(await focusVisible(page)).toBe(true);
    await sel.selectOption('deleted');
    await settle(page);
    const m = await noHScroll(page);
    expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.cw);
    expect(await axeSC(page)).toEqual([]);
    const restore = page.getByRole('button', { name: /Khôi phục/ });
    test.info().annotations.push({ type: 'n11', description: JSON.stringify({ restoreButtons: await restore.count(), text: (await page.locator('main').innerText()).slice(0, 300) }) });
    await sel.selectOption('active');
    await settle(page);
    w.assertClean();
    await ctx.close();
  });
}

// ---------- N12 nút xóa: mở hộp thoại xác nhận bằng bàn phím, Esc đóng, focus quay về; không xóa thật ----------
const DELETES: { role: Role; path: string; name: RegExp }[] = [
  { role: 'researcher', path: '/app/lo', name: /^Xóa lô \d+$/ },
  { role: 'admin', path: '/app/mang-luoi', name: /^Xóa mạng lưới \d+$/ },
  { role: 'admin', path: '/app/quan-tri/phan-hoi', name: /^Xóa phản hồi #\d+$/ },
  { role: 'researcher', path: '/app/bao-cao', name: /^Xóa báo cáo / },
  { role: 'researcher', path: '/app/thong-bao', name: /^Xóa thông báo đã đọc$/ },
  { role: 'admin', path: '/app/quan-tri/vung', name: /^Xóa vùng / },
];
for (const d of DELETES) {
  for (const width of [1280, 360]) {
    test(`N12 ${d.path} (${d.role}) ${width}px: nút ${d.name.source} có tên, Enter mở xác nhận, axe, Esc đóng, focus về`, async ({ browser }) => {
      const { ctx, page } = await open(browser, d.role, { width, height: 800 });
      const w = watch(page);
      await page.goto(d.path);
      await settle(page);
      const btn = page.getByRole('button', { name: d.name }).first();
      await expect(btn, 'thiếu dữ liệu: không có nút xóa').toBeVisible();
      await btn.scrollIntoViewIfNeeded();
      const bb = (await btn.boundingBox())!;
      const m = await noHScroll(page);
      expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.cw);
      await freeze(page);
      await kbFocus(page, btn);
      expect(await focusVisible(page), 'nút xóa nhận focus không thấy viền').toBe(true);
      await page.keyboard.press('Enter');
      const dlg = page.getByRole('dialog');
      await expect(dlg).toBeVisible();
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'focus phải vào hộp thoại').toBe(true);
      const dm = await noHScroll(page);
      expect(dm.dlgRight, JSON.stringify(dm)).toBeLessThanOrEqual(width);
      expect(await axeSC(page)).toEqual([]);
      test.info().annotations.push({ type: 'n12', description: JSON.stringify({ btn: bb, dlg: (await dlg.innerText()).slice(0, 200) }) });
      await page.keyboard.press('Escape');
      await expect(dlg).toHaveCount(0);
      await expect(btn).toBeFocused();
      w.assertClean();
      await ctx.close();
    });
  }
}

test('N12 /app/thong-bao: nút xóa từng thông báo có tên (không bấm: xóa ngay không hỏi)', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'researcher', { width: 360, height: 800 });
  await page.goto('/app/thong-bao');
  await settle(page);
  const btns = page.getByRole('button', { name: /^Xóa thông báo: / });
  const n = await btns.count();
  test.info().annotations.push({ type: 'n12-item', description: `${n} nút xóa từng thông báo` });
  expect(n, 'thiếu dữ liệu: không có thông báo').toBeGreaterThan(0);
  const outside = await btns.evaluateAll((bs) => bs.filter((b) => b.getBoundingClientRect().right > window.innerWidth).length);
  expect(outside, 'nút xóa tràn ra ngoài khung 360px').toBe(0);
  await ctx.close();
});

// ---------- BUG-R2-05 focus trang Công bố ----------
test('R2-05 Công bố: focus giữ trên nút khi đang gửi; hộp thoại 409 đóng bằng Esc trả focus về nút', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'admin');
  const w = watch(page, [/network: 409 POST .*\/runs\/\d+\/publish$/, /status of 409/]);
  await page.goto('/app/quan-tri/cong-bo');
  await settle(page);
  // Không công bố thật: chặn POST, trả 409 sau 1,5 s.
  let hits = 0;
  await page.route(/\/api\/v1\/runs\/\d+\/publish$/, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    hits++;
    await new Promise((ok) => setTimeout(ok, 1500));
    await r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: 'A3 giả lập: đã có bản công bố cho bộ này.' }) });
  });
  const btn = page.getByRole('button', { name: 'Công bố', exact: true }).first();
  await expect(btn, 'thiếu dữ liệu: không có lần chạy chưa công bố').toBeVisible();
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(btn).toHaveAttribute('aria-busy', 'true');
  const during = await page.evaluate(() => { const a = document.activeElement as HTMLElement; return { tag: a.tagName, text: a.innerText.trim(), busy: a.getAttribute('aria-busy') }; });
  expect(during.tag, JSON.stringify(during)).toBe('BUTTON');
  expect(during.busy).toBe('true');
  // Bấm lần nữa khi đang gửi không gửi thêm.
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible({ timeout: 5000 });
  expect(hits).toBe(1);
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  const after = await page.evaluate(() => { const a = document.activeElement as HTMLElement; return { tag: a.tagName, text: a.innerText.trim() }; });
  test.info().annotations.push({ type: 'r2-05', description: JSON.stringify({ during, after }) });
  await expect(btn).toBeFocused();
  w.assertClean();
  await ctx.close();
});

// ---------- BUG-R2-07 CSP / Permissions-Policy ----------
test('R2-07 header CSP và Permissions-Policy có ở trang và API', async ({ request }) => {
  for (const p of ['/', '/app/lan-chay', '/dang-nhap', '/api/v1/public/regions']) {
    const r = await request.get(`http://localhost:8090${p}`);
    const h = r.headers();
    test.info().annotations.push({ type: 'headers', description: `${p} ${r.status()} csp=${!!h['content-security-policy']} pp=${!!h['permissions-policy']}` });
    if (p.startsWith('/api')) continue;
    expect(h['content-security-policy'], p).toMatch(/script-src 'self'/);
    expect(h['permissions-policy'], p).toBeTruthy();
  }
});

for (const s of SCREENS) {
  test(`R2-07 ${s.path} (${s.role}): không có vi phạm CSP (securitypolicyviolation) khi tải`, async ({ browser }) => {
    const { ctx, page } = await open(browser, s.role);
    await page.addInitScript(() => {
      (window as unknown as { __csp: string[] }).__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI} @${e.sourceFile}:${e.lineNumber}`));
    });
    const w = watch(page);
    if (s.path.includes(':run')) {
      await page.goto('/app/lan-chay');
      await settle(page);
      await page.getByRole('link', { name: /^#\d+$/ }).first().click();
    } else await page.goto(s.path);
    await settle(page);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
    expect(w.problems.filter((p) => /Content Security Policy|Permissions[- ]Policy/i.test(p))).toEqual([]);
    await ctx.close();
  });
}

// ---------- BUG-R2-13 không gọi unread-count khi đang bị bắt đổi mật khẩu ----------
test('R2-13 /doi-mat-khau khi bị bắt đổi mật khẩu: không gọi notifications/unread-count, không 403', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'researcher');
  // Giả lập cờ must_change_password trên phiên thật (không đổi dữ liệu tài khoản).
  await page.route(/\/api\/v1\/auth\/(me|session)$/, async (r) => {
    const res = await r.fetch();
    const body = await res.json();
    if (body?.user) body.user.must_change_password = true; else if (body && typeof body === 'object') { const t = body.data ?? body; t.must_change_password = true; }
    await r.fulfill({ response: res, json: body });
  });
  const calls: string[] = [];
  page.on('request', (q) => { if (/unread-count/.test(q.url())) calls.push(q.url()); });
  const w = watch(page);
  await page.goto('/app/chay');
  await expect(page).toHaveURL(/\/doi-mat-khau/);
  await settle(page);
  await page.waitForTimeout(11_000);
  test.info().annotations.push({ type: 'r2-13', description: JSON.stringify({ url: page.url(), calls: calls.length, bell: await page.getByRole('button', { name: /thông báo/i }).count() }) });
  expect(calls).toEqual([]);
  w.assertClean();
  await ctx.close();
});

// ---------- BUG-R2-20 hook bảng cuộn không gỡ role=status của khung tải ----------
test('R2-20 khung tải giữ role=status khi bảng đổi giữa tràn/không tràn (360 <-> 1280)', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'researcher', { width: 360, height: 800 });
  await page.goto('/app/chay');
  await settle(page);
  await page.route(/\/api\/v1\/runs(\?|$)/, async (r) => { await new Promise((ok) => setTimeout(ok, 6000)); await r.continue(); });
  await page.goto('/app/lan-chay');
  const sk = page.locator('[aria-busy="true"]').first();
  await expect(sk).toBeVisible();
  const states: (string | null)[] = [await sk.getAttribute('role')];
  for (const width of [1280, 360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(300);
    if (await sk.count()) states.push(await sk.getAttribute('role'));
  }
  test.info().annotations.push({ type: 'r2-20', description: JSON.stringify(states) });
  expect(states.every((s) => s === 'status'), JSON.stringify(states)).toBe(true);
  await ctx.close();
});
