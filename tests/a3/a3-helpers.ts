import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';

export type Role = 'admin' | 'researcher' | 'viewer' | 'anon';
export const STATE_DIR = process.env.A3_STATE_DIR ?? '/private/tmp/claude-501/s/919720751521/scratchpad/a3';
export const statePath = (r: Exclude<Role, 'anon'>) => resolve(STATE_DIR, `state-${r}.json`);
export const stateFor = (r: Role) => (r === 'anon' ? { cookies: [], origins: [] } : statePath(r));
const NM = resolve(STATE_DIR, 'node_modules');
export const AXE_JS = resolve(NM, 'axe-core/axe.min.js');
export const WEB_VITALS_JS = resolve(NM, 'web-vitals/dist/web-vitals.attribution.iife.js');

export function seedPassword(r: Exclude<Role, 'anon'>): string {
  const file = resolve(import.meta.dirname, '../../../KhanhHoa-Marine-DBSCAN-Backend/.env');
  const key = `SEED_${r.toUpperCase()}_PASSWORD`;
  const line = readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith(`${key}=`));
  if (!line) throw new Error(`thiếu ${key}`);
  return line.slice(key.length + 1).replace(/^["']|["']$/g, '');
}
export const stateExists = (r: Exclude<Role, 'anon'>) => existsSync(statePath(r));

// Ảnh nền OSM: máy kiểm thử không ra Internet -> thay PNG 1x1 (giống tests/e2e/helpers.ts).
// Vòng 3: ứng dụng đã chuyển sang tile.openstreetmap.de nên chặn cả .de; 23/12 nền đổi sang Esri World Ocean Base
// (016abc9, src/features/map/tiles.ts) nên chặn cả server.arcgisonline.com, không để test tải ô nền thật từ Internet.
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
export async function offlineTiles(page: Page) {
  await page.route(/tile\.openstreetmap\.(org|de)\/|server\.arcgisonline\.com\//, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
}

/** Ghi lỗi Console + pageerror + mọi phản hồi >= 400 (mọi URL, không chỉ /api). allow: mẫu dự kiến. */
export function watch(page: Page, allow: RegExp[] = []) {
  const problems: string[] = [];
  const ok = (s: string) => allow.some((re) => re.test(s));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = m.location();
    const s = `console: ${m.text()} @ ${loc.url}:${loc.lineNumber}`;
    if (!ok(s)) problems.push(s);
  });
  page.on('pageerror', (e) => { const s = `pageerror: ${e.message}\n${e.stack ?? ''}`; if (!ok(s)) problems.push(s); });
  page.on('response', (r) => {
    const s = `network: ${r.status()} ${r.request().method()} ${r.url()}`;
    if (r.status() >= 400 && !ok(s)) problems.push(s);
  });
  page.on('requestfailed', (r) => {
    const s = `requestfailed: ${r.method()} ${r.url()} ${r.failure()?.errorText}`;
    if (!/ERR_ABORTED/.test(s) && !ok(s)) problems.push(s);
  });
  return { problems, assertClean: () => expect(problems, problems.join('\n')).toEqual([]) };
}

/** Chờ trang ổn định: hết request mạng và không còn chữ "Đang tải". */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(/^Đang (tải|kiểm tra)/)).toHaveCount(0, { timeout: 15_000 });
}
