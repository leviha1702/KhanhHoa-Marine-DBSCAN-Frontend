import { test as base, expect, type ConsoleMessage, type Page, type Response } from '@playwright/test';

// Máy kiểm thử không ra được Internet: thay ảnh nền OSM bằng PNG 1x1 để Console không báo ERR_NAME_NOT_RESOLVED.
// Nền bản đồ thật phải kiểm tay trên máy có mạng (ghi ở báo cáo).
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
export const test = base.extend<{ offlineTiles: void }>({
  offlineTiles: [async ({ page }, use) => {
    await page.route(/tile\.openstreetmap\.org|server\.arcgisonline\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
    await use();
  }, { auto: true }],
});
export { expect };
export const MAP_CANVAS = '.leaflet-container canvas';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type Role = 'admin' | 'researcher' | 'viewer';

function seedPasswords(): Record<Role, string> {
  const file = process.env.E2E_BACKEND_ENV ?? resolve(import.meta.dirname, '../../../KhanhHoa-Marine-DBSCAN-Backend/.env');
  const env = Object.fromEntries(
    readFileSync(file, 'utf8').split('\n')
      .map((l) => l.match(/^(SEED_[A-Z]+_PASSWORD)=(.*)$/))
      .filter((m): m is RegExpMatchArray => Boolean(m))
      .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]),
  );
  return { admin: env.SEED_ADMIN_PASSWORD, researcher: env.SEED_RESEARCHER_PASSWORD, viewer: env.SEED_VIEWER_PASSWORD };
}
const PASSWORDS = seedPasswords();
export const emailOf = (r: Role) => `${r}@khdb.test`;

const loginUrl = (next?: string) => (next ? `/dang-nhap?next=${encodeURIComponent(next)}` : '/dang-nhap');
type SavedCookies = Awaited<ReturnType<ReturnType<Page['context']>['cookies']>>;
const sessions = new Map<Role, SavedCookies>();

/** Đăng nhập qua biểu mẫu (dùng cho test kiểm chính luồng đăng nhập). Lưu cookie phiên để login() dùng lại. */
export async function loginViaForm(page: Page, role: Role, next?: string) {
  await page.goto(loginUrl(next));
  await page.getByLabel('Email').fill(emailOf(role));
  await page.getByLabel('Mật khẩu').fill(PASSWORDS[role]);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/dang-nhap/);
  sessions.set(role, await page.context().cookies());
}

/**
 * Có phiên đăng nhập của vai trò: dùng lại cookie phiên đã có trong tiến trình test, hết hạn/bị hủy thì đăng nhập lại qua biểu mẫu.
 * Đăng nhập lại ở mỗi test làm bộ E2E chạy --repeat-each=3 vượt giới hạn 30 lần đăng nhập/phút/IP (đúng thiết kế, vòng 2).
 */
export async function login(page: Page, role: Role, next?: string) {
  const saved = sessions.get(role);
  if (saved) {
    await page.context().addCookies(saved);
    await page.goto(loginUrl(next));
    // Trang đăng nhập tự chuyển đi khi phiên còn hiệu lực.
    if (await page.waitForURL((u) => !u.pathname.startsWith('/dang-nhap'), { timeout: 5000 }).then(() => true, () => false)) return;
    sessions.delete(role);
    await page.context().clearCookies();
  }
  await loginViaForm(page, role, next);
}

export async function logout(page: Page) {
  await page.locator('.dropdown > button[aria-label]').click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page.locator('.dropdown > button[aria-label]')).toHaveCount(0);
}

/**
 * Ghi lỗi Console và response 4xx/5xx ngoài dự kiến trong suốt test.
 * allow: mẫu URL hoặc text được phép (ví dụ 422 khi cố ý gửi sai).
 */
export function watchPage(page: Page, allow: RegExp[] = []) {
  const problems: string[] = [];
  const allowed = (s: string) => allow.some((re) => re.test(s));
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error' && !allowed(m.text())) problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => { if (!allowed(e.message)) problems.push(`pageerror: ${e.message}`); });
  page.on('response', (r: Response) => {
    const s = r.status();
    const line = `${s} ${r.request().method()} ${r.url()}`;
    if (s >= 400 && r.url().includes('/api/') && !allowed(line)) problems.push(`network: ${line}`);
  });
  return {
    problems,
    assertClean: () => expect(problems, problems.join('\n')).toEqual([]),
  };
}

/** Trang không tràn ngang: scrollWidth của tài liệu không vượt chiều rộng khung nhìn. */
export async function expectNoHorizontalOverflow(page: Page) {
  const { sw, vw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth }));
  expect(sw, `scrollWidth ${sw} > viewport ${vw}`).toBeLessThanOrEqual(vw);
}

export const uniq = (p: string) => `${p}-${Date.now().toString(36)}`;
