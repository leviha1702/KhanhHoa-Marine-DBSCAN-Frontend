import { test, expect } from '@playwright/test';
import { offlineTiles, settle, stateFor, type Role } from './a3-helpers';
import { fmtSamples, sampleHeap, type HeapSample } from './heap-measure';

// A3 cổng 6 - heap: điều hướng trong SPA (bấm menu, không tải lại trang) qua các màn hình 5 vòng,
// sau mỗi vòng ép GC rồi đo đối tượng ứng dụng và DOM (heap-measure.ts). Vòng 1 là khởi động (nạp chunk, cache react-query);
// đạt khi vòng 5 không vượt 110% mức cao nhất của vòng 2-3 với cả 3 số đo (không tăng mãi).

const ROUTES: { role: Role; start: string; nav: string; links: string[] }[] = [
  { role: 'anon', start: '/', nav: 'header nav[aria-label="Trang công khai"]', links: ['/so-sanh-ban-do', '/so-sanh', '/'] },
  { role: 'researcher', start: '/app/chay', nav: 'nav[aria-label="Khu làm việc"]', links: ['/app/lan-chay', '/app/so-sanh', '/app/on-dinh', '/app/du-lieu', '/app/mang-luoi', '/app/lo', '/app/chay'] },
  { role: 'admin', start: '/app/quan-tri/vung', nav: 'nav[aria-label="Khu làm việc"]', links: ['/app/quan-tri/cong-bo', '/app/quan-tri/tai-khoan', '/app/quan-tri/nhat-ky', '/app/quan-tri/phan-hoi', '/app/quan-tri/hang-doi', '/app/quan-tri/vung'] },
];

// Lựa chọn (a) của người dùng 2026-12-21: đo đối tượng ứng dụng (heap trừ mã biên dịch) và DOM (nút, listener), xem heap-measure.ts.
const KEYS = ['appMB', 'domNodes', 'listeners'] as const;

for (const r of ROUTES) {
  test(`heap: ${r.role} điều hướng ${r.links.length} màn hình x 5 vòng không tăng mãi`, async ({ browser }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext({ storageState: stateFor(r.role), baseURL: 'http://localhost:8090', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await offlineTiles(page);
    const cdp = await ctx.newCDPSession(page);
    await page.goto(r.start);
    await settle(page);
    const rounds: HeapSample[] = [await sampleHeap(cdp)];
    for (let i = 0; i < 5; i++) {
      for (const href of r.links) {
        await page.locator(`${r.nav} a[href="${href}"]`).first().click();
        await expect(page).toHaveURL(new RegExp(`${href.replace(/\//g, '\\/')}$`));
        await settle(page);
      }
      rounds.push(await sampleHeap(cdp));
    }
    test.info().annotations.push({ type: 'heap', description: fmtSamples(rounds) });
    for (const k of KEYS) {
      const plateau = Math.max(rounds[2][k], rounds[3][k]);
      expect(rounds[5][k], `${k}: ${fmtSamples(rounds)}`).toBeLessThanOrEqual(+(plateau * 1.1).toFixed(3));
    }
    await ctx.close();
  });
}
