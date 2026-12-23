import { test as setup, expect, request } from '@playwright/test';
import { seedPassword, statePath, stateExists } from './a3-helpers';

// Đăng nhập ít nhất có thể (giới hạn 30 lần/phút/IP): dùng lại phiên đã lưu nếu máy chủ còn nhận.
for (const role of ['admin', 'researcher', 'viewer'] as const) {
  setup(`phiên ${role}`, async ({ page, baseURL }) => {
    if (stateExists(role)) {
      const ctx = await request.newContext({ baseURL, storageState: statePath(role), extraHTTPHeaders: { Accept: 'application/json', Referer: `${baseURL}/` } });
      const res = await ctx.get('/api/v1/auth/session');
      const body = res.ok() ? await res.json() : null;
      await ctx.dispose();
      if (body?.authenticated && body.user?.role === role) return;
    }
    await page.goto('/dang-nhap');
    await page.getByLabel('Email').fill(`${role}@khdb.test`);
    await page.getByLabel('Mật khẩu').fill(seedPassword(role));
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).not.toHaveURL(/\/dang-nhap/);
    await page.context().storageState({ path: statePath(role) });
  });
}
