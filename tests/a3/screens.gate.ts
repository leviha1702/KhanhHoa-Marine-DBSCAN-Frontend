import { readFileSync } from 'node:fs';
import { test, expect, type Page, type Browser } from '@playwright/test';
import { AXE_JS, offlineTiles, settle, stateFor, watch, WEB_VITALS_JS, type Role } from './a3-helpers';
import { DENIED, SCREENS, type Screen } from './screens';

// A3 - cổng kiểm trình duyệt cho từng màn hình (qa-testing Bước 5):
// Console/Network sạch sau tải + thao tác chính, axe 0 serious/critical, bàn phím, không cuộn ngang 360/768/1280,
// web-vitals LCP/CLS/INP. Mỗi test mở context mới (trạng thái sạch).

// 422 khi cố ý gửi biểu mẫu rỗng là dự kiến.
const EXPECTED_422 = [/network: 422 POST .*\/api\/v1\/auth\/(login|change-password)$/, /status of 422/];

async function open(browser: Browser, role: Role, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ storageState: stateFor(role), viewport, locale: 'vi-VN', baseURL: 'http://localhost:8090' });
  const page = await ctx.newPage();
  await offlineTiles(page);
  return { ctx, page };
}

/** Mở màn hình; ':run' = lần chạy đầu tiên trong Lịch sử lần chạy (đi qua giao diện, không gọi CSDL). */
async function gotoScreen(page: Page, s: Screen) {
  if (s.path.includes(':run')) {
    await page.goto('/app/lan-chay');
    await settle(page);
    const first = page.getByRole('link', { name: /^#\d+$/ }).first();
    await expect(first, 'thiếu dữ liệu: chưa có lần chạy').toBeVisible();
    await first.click();
    await expect(page).toHaveURL(/\/app\/lan-chay\/\d+$/);
  } else {
    await page.goto(s.path);
  }
  await settle(page);
}

const modal = (page: Page) => page.getByRole('dialog');

/** Thao tác chính (không phá dữ liệu) của từng màn hình. */
const ACTIONS: Record<string, (page: Page) => Promise<void>> = {
  'ban-do-cong-khai': async (p) => { await p.getByRole('button', { name: 'Độ mặn' }).click(); await expect(p.getByRole('button', { name: 'Độ mặn' })).toHaveAttribute('aria-pressed', 'true'); },
  'so-sanh-ban-do': async (p) => { await p.locator('main select').nth(2).selectOption({ index: 1 }); },
  'so-sanh-cong-khai': async (p) => { await p.getByRole('tab', { name: 'Davies-Bouldin' }).click(); await expect(p.getByRole('tab', { name: 'Davies-Bouldin' })).toHaveAttribute('aria-selected', 'true'); },
  'dang-nhap': async (p) => { await p.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); await expect(p).toHaveURL(/\/dang-nhap/); },
  'doi-mat-khau': async (p) => { await p.getByRole('button', { name: 'Đổi mật khẩu' }).click(); await expect(p).toHaveURL(/\/doi-mat-khau/); },
  'khong-co-quyen': async (p) => { await p.getByRole('link', { name: 'Về bản đồ' }).click(); await expect(p).toHaveURL(/\/$/); },
  'trang-404': async (p) => { await p.getByRole('link', { name: 'Về bản đồ' }).click(); await expect(p).toHaveURL(/\/$/); },
  'app-chay': async (p) => { await p.getByRole('button', { name: 'Gợi ý tham số' }).click(); },
  'app-lo': async (p) => { await p.locator('main select').first().selectOption({ index: 2 }); },
  'app-lan-chay': async (p) => { await p.locator('main select').first().selectOption({ index: 1 }); },
  'app-lan-chay-chi-tiet': async (p) => { await expect(p.locator('main .leaflet-container canvas').first()).toBeVisible(); await expect.poll(() => p.locator('main canvas').evaluateAll((cs) => cs.filter((c) => (c as HTMLCanvasElement).width > 0).length)).toBeGreaterThan(0); const d = p.waitForEvent('download'); await p.getByRole('button', { name: 'Tải PNG bản đồ' }).click(); await d; },
  'app-mau-cau-hinh': async (p) => { await p.getByRole('button', { name: /^Sửa mẫu/ }).first().click(); await expect(modal(p)).toBeVisible(); },
  'app-so-sanh': async (p) => { await p.getByRole('tab', { name: 'Davies-Bouldin' }).click(); await expect(p.getByRole('tab', { name: 'Davies-Bouldin' })).toHaveAttribute('aria-selected', 'true'); },
  'app-on-dinh': async (p) => { await p.locator('main select').nth(1).selectOption({ index: 1 }); },
  'app-bao-cao': async (p) => { await p.getByRole('button', { name: 'Trang sau' }).click(); },
  'app-du-lieu': async (p) => { await p.getByRole('button', { name: 'Trang sau' }).click(); },
  'app-mang-luoi': async (p) => { await p.getByRole('button', { name: 'Xem trên bản đồ' }).first().click(); },
  'app-thong-bao': async (p) => { await p.locator('main a[href]').first().click(); },
  'qt-vung': async (p) => { await p.getByRole('button', { name: /^Sửa vùng/ }).first().click(); await expect(modal(p)).toBeVisible(); },
  'qt-cong-bo': async (p) => { await p.locator('main select').nth(1).selectOption({ index: 1 }); },
  'qt-tai-khoan': async (p) => { await p.getByRole('button', { name: 'Thêm tài khoản' }).click(); await expect(modal(p)).toBeVisible(); },
  'qt-nhat-ky': async (p) => { await p.getByRole('button', { name: 'Trang sau' }).click(); },
  'qt-phan-hoi': async (p) => { await p.getByRole('button', { name: /^Xem phản hồi/ }).first().click(); await expect(modal(p)).toBeVisible(); },
  'qt-hang-doi': async (p) => { await p.getByRole('button', { name: 'Làm mới' }).click(); },
};

/** Điều khiển để thử Enter/Space + Esc: [locator, phím, kiểm hiệu ứng]. Hộp thoại: Enter mở, Esc đóng, focus quay về nút. */
type Kb = { target: (p: Page) => ReturnType<Page['locator']>; key: 'Enter' | 'Space'; effect: 'dialog' | 'pressed' | 'selected' | 'url' };
// exact: vòng 3 có nút "Xóa thông báo: Phản hồi #.." (N12) cũng chứa chữ Phản hồi.
const fb = (p: Page) => p.getByRole('button', { name: 'Phản hồi', exact: true });
const KEYBOARD: Record<string, Kb> = {
  'ban-do-cong-khai': { target: (p) => p.getByRole('button', { name: 'Độ mặn' }), key: 'Space', effect: 'pressed' },
  'so-sanh-ban-do': { target: fb, key: 'Enter', effect: 'dialog' },
  'so-sanh-cong-khai': { target: fb, key: 'Space', effect: 'dialog' },
  'dang-nhap': { target: fb, key: 'Enter', effect: 'dialog' },
  'doi-mat-khau': { target: fb, key: 'Enter', effect: 'dialog' },
  'khong-co-quyen': { target: (p) => p.getByRole('link', { name: 'Về bản đồ' }), key: 'Enter', effect: 'url' },
  'trang-404': { target: (p) => p.getByRole('link', { name: 'Về bản đồ' }), key: 'Enter', effect: 'url' },
  'app-chay': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-lo': { target: fb, key: 'Space', effect: 'dialog' },
  'app-lan-chay': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-lan-chay-chi-tiet': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-mau-cau-hinh': { target: (p) => p.getByRole('button', { name: /^Sửa mẫu/ }).first(), key: 'Enter', effect: 'dialog' },
  'app-so-sanh': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-on-dinh': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-bao-cao': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-du-lieu': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-mang-luoi': { target: fb, key: 'Enter', effect: 'dialog' },
  'app-thong-bao': { target: fb, key: 'Enter', effect: 'dialog' },
  'qt-vung': { target: (p) => p.getByRole('button', { name: 'Khai báo vùng' }), key: 'Enter', effect: 'dialog' },
  'qt-cong-bo': { target: (p) => p.getByRole('button', { name: /^(Hủy công bố|Công bố)$/ }).first(), key: 'Space', effect: 'dialog' },
  'qt-tai-khoan': { target: (p) => p.getByRole('button', { name: 'Thêm tài khoản' }), key: 'Enter', effect: 'dialog' },
  'qt-nhat-ky': { target: fb, key: 'Enter', effect: 'dialog' },
  'qt-phan-hoi': { target: (p) => p.getByRole('button', { name: /^Xem phản hồi/ }).first(), key: 'Space', effect: 'dialog' },
  'qt-hang-doi': { target: fb, key: 'Enter', effect: 'dialog' },
};

/** Tắt transition/animation để đo trạng thái cuối (màu chữ, viền focus), không đo giữa chừng hiệu ứng chuyển. */
async function freezeTransitions(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
}

async function axeSeriousCritical(page: Page) {
  await freezeTransitions(page);
  // Vòng 2: Prod có CSP script-src 'self' chặn addScriptTag (script inline); evaluate qua DevTools không bị CSP chặn, CSP vẫn bật cho ứng dụng.
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(readFileSync(AXE_JS, 'utf8'));
  return page.evaluate(async () => {
    // @ts-expect-error axe nạp qua script tag
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return (r.violations as { id: string; impact: string; nodes: { target: string[] }[] }[])
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

for (const s of SCREENS) {
  test.describe(`${s.name} [${s.fx}] (${s.role})`, () => {
    test(`console-network: tải + thao tác chính không lỗi`, async ({ browser }) => {
      const { ctx, page } = await open(browser, s.role);
      const w = watch(page, EXPECTED_422);
      await gotoScreen(page, s);
      await ACTIONS[s.name](page);
      await settle(page);
      w.assertClean();
      await ctx.close();
    });

    test(`axe: 0 vi phạm serious/critical (sau tải và sau thao tác chính)`, async ({ browser }) => {
      const { ctx, page } = await open(browser, s.role);
      await gotoScreen(page, s);
      const before = await axeSeriousCritical(page);
      await ACTIONS[s.name](page);
      await settle(page);
      const after = await axeSeriousCritical(page);
      expect({ before, after }).toEqual({ before: [], after: [] });
      await ctx.close();
    });

    test(`axe 360px: 0 vi phạm serious/critical sau tải (giao diện điện thoại)`, async ({ browser }) => {
      const { ctx, page } = await open(browser, s.role, { width: 360, height: 800 });
      await gotoScreen(page, s);
      expect(await axeSeriousCritical(page)).toEqual([]);
      await ctx.close();
    });

    for (const width of [360, 768, 1280]) {
      test(`viewport ${width}: không cuộn ngang`, async ({ browser }) => {
        const { ctx, page } = await open(browser, s.role, { width, height: 800 });
        await gotoScreen(page, s);
        const { sw, cw } = await page.evaluate(() => ({ sw: document.scrollingElement!.scrollWidth, cw: document.scrollingElement!.clientWidth }));
        expect(sw, `scrollWidth ${sw} > clientWidth ${cw} ở ${width}px`).toBeLessThanOrEqual(cw);
        await ctx.close();
      });
    }

    test(`bàn phím: Tab tới mọi điều khiển, focus nhìn thấy, không bẫy focus`, async ({ browser }) => {
      const { ctx, page } = await open(browser, s.role);
      await gotoScreen(page, s);
      await freezeTransitions(page);
      // Ứng viên: điều khiển nhìn thấy, tabindex >= 0, không disabled. Lưu kiểu dáng lúc chưa focus để so với lúc focus.
      const expected: number = await page.evaluate(() => {
        const sig = (e: HTMLElement) => { const c = getComputedStyle(e); const a = getComputedStyle(e, '::after'); const b = getComputedStyle(e, '::before');
          return [c.outlineStyle, c.outlineWidth, c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor, c.color, c.textDecorationLine, c.top, a.content, a.backgroundColor, a.boxShadow, b.content, b.boxShadow].join('|'); };
        (window as unknown as { __a3sig: typeof sig }).__a3sig = sig;
        const sel = 'a[href], button, input, select, textarea, [tabindex]';
        let i = 0;
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          const st = getComputedStyle(el);
          const vis = el.getClientRects().length > 0 && st.visibility !== 'hidden';
          if (!vis || el.tabIndex < 0 || (el as HTMLButtonElement).disabled || el.closest('[inert],[aria-hidden="true"]')) continue;
          if (el instanceof HTMLInputElement && el.type === 'radio' && !el.checked && document.querySelector(`input[type=radio][name="${el.name}"]:checked`)) continue;
          el.dataset.a3Cand = String(i++);
          el.dataset.a3Sig = el === document.activeElement ? '' : sig(el);
        }
        // Điểm bắt đầu Tab ở đầu trang (trang có thể tự focus một ô nhập khi tải).
        const start = document.createElement('span');
        start.tabIndex = -1;
        document.body.prepend(start);
        start.focus();
        return i;
      });
      const visited = new Set<string>();
      const invisible: string[] = [];
      let cycled = false;
      let last = '';
      let stuck = 0;
      for (let k = 0; k < expected * 3 + 25; k++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const sig = (window as unknown as { __a3sig: (e: HTMLElement) => string }).__a3sig;
          const c = getComputedStyle(el);
          const outlined = c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0;
          const changed = !!el.dataset.a3Sig && el.dataset.a3Sig !== sig(el);
          // input date: Tab thứ 4 vào nút lịch trong shadow DOM (vòng focus gốc của Chrome, đã kiểm bằng ảnh), host không khớp :focus.
          const nativePicker = el instanceof HTMLInputElement && /^(date|time|month|week|datetime-local)$/.test(el.type) && !el.matches(':focus');
          // Phần tử được vẽ lại sau khi đánh dấu, hoặc đang được tự focus lúc tải: so lại sau vòng Tab.
          if (!outlined && !el.dataset.a3Sig) { el.dataset.a3Pending = '1'; return { cand: el.dataset.a3Cand ?? null, visible: true, label: '', key: el.dataset.a3Cand ?? `p${Math.random()}` }; }
          const label = `${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') || el.innerText || el.getAttribute('name') || el.id || el.className || '').toString().trim().slice(0, 40)}`;
          return { cand: el.dataset.a3Cand ?? null, visible: outlined || changed || nativePicker, label, key: el.dataset.a3Cand ?? label };
        });
        if (!info) { cycled = true; break; }
        if (info.key === last) stuck++; else stuck = 0;
        last = info.key;
        if (visited.has(info.key) && info.cand === '0') { cycled = true; break; }
        if (info.cand !== null && info.cand !== undefined) visited.add(info.cand);
        if (!info.visible) invisible.push(info.label);
        // input date có 3 đoạn (ngày/tháng/năm) nhận Tab riêng; > 5 lần liên tiếp cùng phần tử mới coi là kẹt.
        if (stuck > 5) break;
      }
      // Vòng Tab đã ra khỏi trang (thanh trình duyệt): Tab thêm một lần để trang có lại focus trước khi so kiểu dáng.
      await page.keyboard.press('Tab');
      invisible.push(...await page.evaluate(() => {
        const sig = (window as unknown as { __a3sig: (e: HTMLElement) => string }).__a3sig;
        return [...document.querySelectorAll<HTMLElement>('[data-a3-pending]')].filter((el) => {
          el.focus(); const on = sig(el); el.blur(); const off = sig(el);
          return on === off;
        }).map((el) => `(so lại) ${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') || el.innerText || el.id || '').trim().slice(0, 40)}`);
      }));
      const missed: string[] = await page.evaluate((v) => [...document.querySelectorAll<HTMLElement>('[data-a3-cand]')]
        .filter((e) => !v.includes(e.dataset.a3Cand!))
        .map((e) => `${e.tagName.toLowerCase()}:${(e.getAttribute('aria-label') || e.innerText || e.getAttribute('name') || e.id || '').trim().slice(0, 40)}`), [...visited]);
      expect({ trapped: !cycled && stuck > 5, missed, invisible: [...new Set(invisible)] }).toEqual({ trapped: false, missed: [], invisible: [] });
      await ctx.close();
    });

    test(`bàn phím: Enter/Space kích hoạt, Esc đóng hộp thoại, focus quay về`, async ({ browser }) => {
      const { ctx, page } = await open(browser, s.role);
      await gotoScreen(page, s);
      const kb = KEYBOARD[s.name];
      const t = kb.target(page);
      await t.focus();
      await page.keyboard.press(kb.key);
      if (kb.effect === 'pressed') await expect(t).toHaveAttribute('aria-pressed', 'true');
      if (kb.effect === 'selected') await expect(t).toHaveAttribute('aria-selected', 'true');
      if (kb.effect === 'url') await expect(page).toHaveURL(/\/$/);
      if (kb.effect === 'dialog') {
        await expect(modal(page)).toBeVisible();
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'focus phải vào trong hộp thoại').toBe(true);
        for (let i = 0; i < 15; i++) await page.keyboard.press('Tab');
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'Tab phải giữ focus trong hộp thoại mở (aria-modal)').toBe(true);
        await page.keyboard.press('Escape');
        await expect(modal(page)).toHaveCount(0);
        await expect(t).toBeFocused();
      }
      await ctx.close();
    });

    test(`web-vitals: LCP <= 2500 ms, CLS <= 0.1, INP <= 200 ms`, async ({ browser }) => {
      const { ctx, page } = await open(browser, s.role);
      await page.addInitScript({ content: `${readFileSync(WEB_VITALS_JS, 'utf8')}
        window.__vitals = {};
        const put = (m) => { window.__vitals[m.name] = m.value; };
        const cls = (m) => { window.__vitals.CLS = m.value; window.__vitals.CLS_src = m.attribution && m.attribution.largestShiftTarget; };
        webVitals.onLCP(put, { reportAllChanges: true }); webVitals.onCLS(cls, { reportAllChanges: true }); webVitals.onINP(put, { reportAllChanges: true, durationThreshold: 0 });` });
      await gotoScreen(page, s);
      const clsLoad = await page.evaluate(() => (window as unknown as { __vitals: Record<string, number> }).__vitals.CLS ?? 0);
      // INP đo bằng tương tác thật: click + gõ phím trên thao tác chính.
      await ACTIONS[s.name](page);
      await page.keyboard.press('Tab');
      await settle(page);
      await expect.poll(() => page.evaluate(() => (window as unknown as { __vitals: Record<string, number> }).__vitals.INP), { timeout: 10_000 }).toBeDefined();
      const v = await page.evaluate(() => (window as unknown as { __vitals: Record<string, number> }).__vitals);
      Object.assign(v, { CLS_load: clsLoad });
      test.info().annotations.push({ type: 'vitals', description: JSON.stringify(v) });
      expect({ LCP: v.LCP <= 2500, CLS: (v.CLS ?? 0) <= 0.1, INP: v.INP <= 200 }, JSON.stringify(v)).toEqual({ LCP: true, CLS: true, INP: true });
      await ctx.close();
    });
  });
}

for (const d of DENIED) {
  test(`chặn quyền: ${d.role} mở ${d.path} -> ${d.to}`, async ({ browser }) => {
    const { ctx, page } = await open(browser, d.role);
    const w = watch(page, [/network: 401 GET .*\/api\/v1\/auth\/me$/]);
    await page.goto(d.path);
    await expect(page).toHaveURL(d.to);
    await settle(page);
    w.assertClean();
    await ctx.close();
  });
}
