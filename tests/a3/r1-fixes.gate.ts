import { readFileSync } from 'node:fs';
import { test, expect, type Page, type Browser } from '@playwright/test';
import { AXE_JS, offlineTiles, settle, stateFor, watch, type Role } from './a3-helpers';

// A3 vòng 2 - kiểm riêng từng bản sửa lỗi trình duyệt của vòng 1 (BUG-R1-02/04/05/06/07/22/23/24) và nghi vấn N-14.
// Mỗi test mở context mới (trạng thái sạch); chạy với --repeat-each để có >= 2 lần tái hiện.

async function open(browser: Browser, role: Role, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ storageState: stateFor(role), viewport, locale: 'vi-VN', baseURL: 'http://localhost:8090' });
  const page = await ctx.newPage();
  await offlineTiles(page);
  return { ctx, page };
}

async function axeRules(page: Page, rules: string[], context: string = 'document') {
  // Vòng 2: Prod có CSP script-src 'self' chặn addScriptTag (script inline); evaluate qua DevTools không bị CSP chặn, CSP vẫn bật cho ứng dụng.
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(readFileSync(AXE_JS, 'utf8'));
  return page.evaluate(async ({ rules, context }) => {
    // @ts-expect-error axe nạp qua script tag
    const r = await window.axe.run(context === 'document' ? document : context, { runOnly: { type: 'rule', values: rules }, resultTypes: ['violations'] });
    return (r.violations as { id: string; nodes: { target: string[] }[] }[]).map((v) => `${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  }, { rules, context });
}

const APP_SCREENS: [Role, string][] = [
  ['researcher', '/app/chay'], ['researcher', '/app/lo'], ['researcher', '/app/lan-chay'], ['researcher', '/app/mau-cau-hinh'],
  ['researcher', '/app/so-sanh'], ['researcher', '/app/on-dinh'], ['researcher', '/app/bao-cao'], ['researcher', '/app/du-lieu'],
  ['researcher', '/app/mang-luoi'], ['researcher', '/app/thong-bao'], ['viewer', '/doi-mat-khau'],
  ['admin', '/app/quan-tri/vung'], ['admin', '/app/quan-tri/cong-bo'], ['admin', '/app/quan-tri/tai-khoan'],
  ['admin', '/app/quan-tri/nhat-ky'], ['admin', '/app/quan-tri/phan-hoi'], ['admin', '/app/quan-tri/hang-doi'],
];

test.describe('R1-02 nút Phản hồi < 768px có tên', () => {
  for (const [role, path] of APP_SCREENS) {
    test(`${path} (${role}) 360px`, async ({ browser }) => {
      const { ctx, page } = await open(browser, role, { width: 360, height: 800 });
      await page.goto(path);
      await settle(page);
      const btn = page.locator('.topbar-actions button').first();
      await expect(btn).toBeVisible();
      await expect(btn).toHaveAccessibleName('Phản hồi');
      expect(await axeRules(page, ['button-name'])).toEqual([]);
      await ctx.close();
    });
  }
});

test('R1-04 không lỗi clearRect khi vào/ra bản đồ nhiều lần (/ <-> /so-sanh-ban-do)', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'anon');
  const w = watch(page);
  await page.goto('/');
  await settle(page);
  for (let i = 0; i < 5; i++) {
    await page.locator('header nav[aria-label="Trang công khai"] a[href="/so-sanh-ban-do"]').click();
    await settle(page);
    await page.locator('header nav[aria-label="Trang công khai"] a[href="/"]').click();
    await settle(page);
  }
  // Đổi lớp/tháng làm vẽ lại canvas.
  await page.getByRole('button', { name: 'Độ mặn' }).click();
  await settle(page);
  w.assertClean();
  await ctx.close();
});

for (const width of [320, 360]) {
  for (const path of ['/', '/so-sanh-ban-do', '/so-sanh', '/dang-nhap', '/khong-co-quyen', '/a3-khong-ton-tai']) {
    test(`R1-05 ${path} ${width}px khách không cuộn ngang, nút Đăng nhập nằm trong khung`, async ({ browser }) => {
      const { ctx, page } = await open(browser, 'anon', { width, height: 800 });
      await page.goto(path);
      await settle(page);
      const m = await page.evaluate(() => {
        const login = [...document.querySelectorAll<HTMLElement>('header a, header button')].find((e) => e.innerText.trim() === 'Đăng nhập');
        return { sw: document.scrollingElement!.scrollWidth, cw: document.scrollingElement!.clientWidth, right: login ? login.getBoundingClientRect().right : null };
      });
      expect(m.sw, JSON.stringify(m)).toBeLessThanOrEqual(m.cw);
      if (m.right !== null) expect(m.right, JSON.stringify(m)).toBeLessThanOrEqual(m.cw);
      await ctx.close();
    });
  }
}

test('R1-06 mục lớp bản đồ đang chọn tương phản >= 4.5:1', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'anon');
  await page.goto('/');
  await settle(page);
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
  const items = page.locator('.layer-item[aria-pressed="true"]');
  await expect(items.first()).toBeVisible();
  const res = await items.evaluateAll((els) => {
    const rgb = (s: string) => { const m = s.match(/[\d.]+/g)!.map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => { const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el: Element | null): { r: number; g: number; b: number } => {
      for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0) return c; }
      return { r: 255, g: 255, b: 255 };
    };
    return els.map((el) => {
      const fg = rgb(getComputedStyle(el).color); const bg = bgOf(el);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return { text: (el as HTMLElement).innerText.trim(), color: getComputedStyle(el).color, bg: `rgb(${bg.r}, ${bg.g}, ${bg.b})`, ratio: +((a + 0.05) / (b + 0.05)).toFixed(2) };
    });
  });
  test.info().annotations.push({ type: 'contrast', description: JSON.stringify(res) });
  for (const r of res) expect(r.ratio, JSON.stringify(r)).toBeGreaterThanOrEqual(4.5);
  expect(await axeRules(page, ['color-contrast'], '.layer-list')).toEqual([]);
  await ctx.close();
});

const TABLE_SCREENS: [Role, string][] = APP_SCREENS.filter(([, p]) => p !== '/doi-mat-khau').concat([['anon', '/so-sanh']]);
for (const width of [360, 768]) {
  test.describe(`R1-07 .table-wrap tràn ở ${width}px nhận focus bàn phím`, () => {
    for (const [role, path] of TABLE_SCREENS) {
      test(`${path} (${role})`, async ({ browser }) => {
        const { ctx, page } = await open(browser, role, { width, height: 800 });
        await page.goto(path);
        await settle(page);
        await page.waitForTimeout(300); // MutationObserver + requestAnimationFrame của useScrollableRegions
        const wraps = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.table-wrap')].map((el, i) => ({
          i, overflow: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
          tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role'), label: el.getAttribute('aria-label'), tag: el.tagName,
        })));
        test.info().annotations.push({ type: 'table-wrap', description: JSON.stringify(wraps) });
        // BUG-R2-04: ul/ol/table giữ vai trò gốc (list/table), gắn role=region lên chúng vi phạm aria-allowed-role (axe kiểm ngay dưới).
        const native = (w: { tag: string; role: string | null }) => ['UL', 'OL', 'TABLE'].includes(w.tag) && w.role === null;
        const bad = wraps.filter((w) => w.overflow && !(w.tabindex === '0' && (w.role === 'region' || w.role === 'status' || native(w)) && !!w.label));
        expect(bad, JSON.stringify(wraps)).toEqual([]);
        expect(await axeRules(page, ['scrollable-region-focusable', 'aria-prohibited-attr', 'aria-allowed-role'])).toEqual([]);
        // Focus được bằng Tab và cuộn được bằng phím mũi tên.
        const first = wraps.find((w) => w.overflow && w.tabindex === '0');
        if (first) {
          const el = page.locator('.table-wrap').nth(first.i);
          await el.focus();
          await expect(el).toBeFocused();
          const before = await el.evaluate((e) => e.scrollLeft + e.scrollTop);
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('ArrowDown');
          await expect.poll(() => el.evaluate((e) => e.scrollLeft + e.scrollTop)).toBeGreaterThan(before);
        }
        await ctx.close();
      });
    }
  });
}

test('R1-22 khung tải (skeleton) có role=status và không vi phạm aria-prohibited-attr', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'researcher');
  await page.goto('/app/chay');
  await settle(page);
  // Làm chậm danh sách lần chạy để chụp được khung tải.
  await page.route(/\/api\/v1\/runs(\?|$)/, async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
  await page.locator('nav[aria-label="Khu làm việc"] a[href="/app/lan-chay"]').click();
  const sk = page.locator('[aria-busy="true"]').first();
  await expect(sk).toBeVisible();
  await expect(sk).toHaveAttribute('role', 'status');
  expect(await axeRules(page, ['aria-prohibited-attr', 'aria-allowed-attr'])).toEqual([]);
  await ctx.close();
});

test('R1-23 BBoxPreview trong hộp thoại sửa vùng có role=region, không nested-interactive', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'admin');
  await page.goto('/app/quan-tri/vung');
  await settle(page);
  await page.getByRole('button', { name: /^Sửa vùng/ }).first().click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  const box = dlg.getByRole('region', { name: 'Xem trước khung vùng trên bản đồ' });
  await expect(box).toBeVisible();
  await expect(dlg.locator('[role="img"] button, [role="img"] a')).toHaveCount(0);
  expect(await axeRules(page, ['nested-interactive', 'aria-allowed-role'])).toEqual([]);
  await ctx.close();
});

test('R1-24 /robots.txt là text/plain hợp lệ', async ({ request }) => {
  const r = await request.get('http://localhost:8090/robots.txt');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toMatch(/^text\/plain/);
  const body = await r.text();
  expect(body).not.toMatch(/<html/i);
  for (const line of body.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) expect(line).toMatch(/^(User-agent|Allow|Disallow|Sitemap|Crawl-delay):\s*\S/i);
});

test('N-14 bấm "Tải PNG bản đồ" khi bản đồ chưa vẽ xong: tải được hoặc có báo', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'researcher');
  await page.goto('/app/lan-chay');
  await settle(page);
  const href = await page.getByRole('link', { name: /^#\d+$/ }).first().getAttribute('href');
  // Nhãn cụm về chậm 4 s: nút hiện (lần chạy done) nhưng canvas chưa có.
  await page.route(/\/api\/v1\/runs\/\d+\/labels/, async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue(); });
  await page.goto(href!);
  const btn = page.getByRole('button', { name: 'Tải PNG bản đồ' });
  await expect(btn).toBeVisible();
  const canvases = await page.locator('main section[aria-label="Bản đồ cụm"] canvas').evaluateAll((cs) => cs.filter((c) => (c as HTMLCanvasElement).width > 0).length);
  const dl = page.waitForEvent('download', { timeout: 2500 }).then(() => 'download').catch(() => null);
  await btn.click();
  const got = await dl;
  const feedback = await page.locator('[role="status"], [role="alert"], .toast').filter({ hasText: /PNG|bản đồ|chưa|vẽ/i }).count();
  test.info().annotations.push({ type: 'n14', description: JSON.stringify({ canvasesBeforeClick: canvases, download: got, feedback, disabled: await btn.isDisabled() }) });
  expect(got === 'download' || feedback > 0 || (await btn.isDisabled()), `canvas có kích thước lúc bấm: ${canvases}; không tải, không báo`).toBe(true);
  await ctx.close();
});
