import { expect, login, test, watchPage } from './helpers';

// N6: trang theo dõi hàng đợi đọc API thật, hiện đủ 3 hàng và mục job lỗi; người không phải quản trị viên không vào được.
test('N6: quản trị viên xem trạng thái 3 hàng đợi và job lỗi', async ({ page }) => {
  const w = watchPage(page);
  await login(page, 'admin', '/app/quan-tri/hang-doi');
  await expect(page.getByRole('heading', { name: 'Theo dõi hàng đợi' })).toBeVisible();
  const table = page.getByRole('table').filter({ has: page.getByText('Trạng thái từng hàng đợi') });
  for (const name of ['default', 'batch', 'maintenance']) await expect(table.getByRole('rowheader').filter({ hasText: name })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Job lỗi/ })).toBeVisible();
  const res = page.waitForResponse((r) => r.url().includes('/api/v1/queues') && r.status() === 200);
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await res;
  await expect(page.getByRole('navigation').getByRole('link', { name: /Hàng đợi/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/n6-queues.png', fullPage: true });
  w.assertClean();
});

test('N6: nhà nghiên cứu không thấy trang hàng đợi', async ({ page }) => {
  await login(page, 'researcher', '/app/quan-tri/hang-doi');
  await expect(page.getByRole('heading', { name: 'Theo dõi hàng đợi' })).toHaveCount(0);
});
