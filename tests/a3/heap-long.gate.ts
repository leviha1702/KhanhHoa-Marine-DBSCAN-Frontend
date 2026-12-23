import { test, expect } from '@playwright/test';
import { offlineTiles, settle, stateFor, type Role } from './a3-helpers';
import { fmtSamples, sampleHeap, type HeapSample } from './heap-measure';

// A3 vòng 2 - N-03: heap qua 10 vòng điều hướng SPA (cùng tuyến với heap.gate.ts). Vòng 1 là khởi động.
// Đạt khi vòng 10 không vượt 110% mức cao nhất vòng 2-3, và đỉnh nửa sau (6-10) không vượt đỉnh nửa đầu (2-5) quá 10%.
// Lựa chọn (b) của người dùng 2026-12-23: so đỉnh thay cho so trung bình, vì DOM nhảy giữa 2 mức ổn định (vd 1135 và 1912 nút)
// tùy màn hình còn giữ trong bộ nhớ đệm khi lấy mẫu; tăng mãi thì đỉnh vẫn phải vượt.

const ROUTES: { role: Role; start: string; nav: string; links: string[] }[] = [
  { role: 'anon', start: '/', nav: 'header nav[aria-label="Trang công khai"]', links: ['/so-sanh-ban-do', '/so-sanh', '/'] },
  { role: 'researcher', start: '/app/chay', nav: 'nav[aria-label="Khu làm việc"]', links: ['/app/lan-chay', '/app/so-sanh', '/app/on-dinh', '/app/du-lieu', '/app/mang-luoi', '/app/lo', '/app/chay'] },
  { role: 'admin', start: '/app/quan-tri/vung', nav: 'nav[aria-label="Khu làm việc"]', links: ['/app/quan-tri/cong-bo', '/app/quan-tri/tai-khoan', '/app/quan-tri/nhat-ky', '/app/quan-tri/phan-hoi', '/app/quan-tri/hang-doi', '/app/quan-tri/vung'] },
];
const ROUNDS = 10;

// Lựa chọn (a) của người dùng 2026-12-21: đo đối tượng ứng dụng (heap trừ mã biên dịch) và DOM (nút, listener), xem heap-measure.ts.
const KEYS = ['appMB', 'domNodes', 'listeners'] as const;

for (const r of ROUTES) {
  test(`heap-10: ${r.role} điều hướng ${r.links.length} màn hình x ${ROUNDS} vòng không tăng mãi`, async ({ browser }) => {
    test.setTimeout(420_000);
    const ctx = await browser.newContext({ storageState: stateFor(r.role), baseURL: 'http://localhost:8090', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await offlineTiles(page);
    const cdp = await ctx.newCDPSession(page);
    await page.goto(r.start);
    await settle(page);
    const rounds: HeapSample[] = [await sampleHeap(cdp)];
    for (let i = 0; i < ROUNDS; i++) {
      for (const href of r.links) {
        await page.locator(`${r.nav} a[href="${href}"]`).first().click();
        await expect(page).toHaveURL(new RegExp(`${href.replace(/\//g, '\\/')}$`));
        await settle(page);
      }
      rounds.push(await sampleHeap(cdp));
    }
    test.info().annotations.push({ type: 'heap', description: fmtSamples(rounds) });
    for (const k of KEYS) {
      const v = rounds.map((x) => x[k]);
      const plateau = Math.max(v[2], v[3]);
      expect(v[ROUNDS], `${k}: ${fmtSamples(rounds)}`).toBeLessThanOrEqual(+(plateau * 1.1).toFixed(3));
      expect(Math.max(...v.slice(6)), `${k}: ${fmtSamples(rounds)}`).toBeLessThanOrEqual(Math.max(...v.slice(2, 6)) * 1.1);
    }
    await ctx.close();
  });
}
