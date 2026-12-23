import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

// A1 vòng 3 · App gắn useScrollableRegions toàn cục (BUG-R1-07/R2-04); UserMenu: viewer không có lối Thông báo (KT-TH-08),
// đăng xuất về trang chủ TRƯỚC khi xóa phiên (KT-E2E-01) để không bị chuyển sang /dang-nhap?next=...

const order: string[] = [];
let me: { name: string; email: string; role: string; must_change_password: boolean } | null = null;
const logout = vi.fn(async () => { order.push('logout'); });
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({ me, logout }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
const toast = vi.fn();
vi.mock('../../src/components/Toast', () => ({ useToast: () => toast, ToastProvider: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../src/routes', async () => {
  const { createMemoryRouter: mk } = await import('react-router');
  return { router: mk([{ path: '/', element: <div className="table-wrap" data-testid="wrap"><table><caption>Bảng thử</caption></table></div> }]) };
});
const { UserMenu } = await import('../../src/layouts/UserMenu');
const { default: App } = await import('../../src/App');

beforeEach(() => { order.length = 0; logout.mockClear(); toast.mockClear(); });

function renderMenu() {
  const router = createMemoryRouter([
    { path: '/app/x', element: <UserMenu /> },
    { path: '/', element: <p>Trang chủ</p> },
  ], { initialEntries: ['/app/x'] });
  router.subscribe((s) => order.push(`nav:${s.location.pathname}`));
  render(<RouterProvider router={router} />);
  return router;
}

it('viewer_khongCoLoiThongBao', async () => {
  me = { name: 'Người xem', email: 'v@khdb.test', role: 'viewer', must_change_password: false };
  renderMenu();
  await userEvent.click(screen.getByRole('button', { name: 'Người xem' }));
  expect(screen.queryByRole('menuitem', { name: /Thông báo/ })).toBeNull();
  expect(screen.getByRole('menuitem', { name: /Đổi mật khẩu/ })).toBeInTheDocument();
});

it('researcher_coLoiThongBao', async () => {
  me = { name: 'NC', email: 'r@khdb.test', role: 'researcher', must_change_password: false };
  renderMenu();
  await userEvent.click(screen.getByRole('button', { name: 'NC' }));
  expect(screen.getByRole('menuitem', { name: /Thông báo/ })).toHaveAttribute('href', '/app/thong-bao');
});

it('dangXuat_veTrangChuTruoc_roiMoiXoaPhien', async () => {
  me = { name: 'NC', email: 'r@khdb.test', role: 'researcher', must_change_password: false };
  const router = renderMenu();
  await userEvent.click(screen.getByRole('button', { name: 'NC' }));
  await userEvent.click(screen.getByRole('menuitem', { name: /Đăng xuất/ }));
  await waitFor(() => expect(toast).toHaveBeenCalledWith({ tone: 'info', title: 'Đã đăng xuất' }));
  expect(order.indexOf('nav:/')).toBeGreaterThanOrEqual(0);
  expect(order.indexOf('nav:/')).toBeLessThan(order.indexOf('logout'));
  expect(router.state.location.pathname).toBe('/');
  expect(router.state.historyAction).toBe('REPLACE');
});

it('app_gangHookKhungCuon_toanCuc', async () => {
  me = null;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  render(<App />);
  const wrap = await screen.findByTestId('wrap');
  Object.defineProperty(wrap, 'scrollWidth', { configurable: true, value: 900 });
  Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 300 });
  wrap.appendChild(document.createElement('span')); // kích MutationObserver → quét lại
  await waitFor(() => expect(wrap).toHaveAttribute('tabindex', '0'));
  expect(wrap).toHaveAttribute('role', 'region');
  expect(wrap).toHaveAttribute('aria-label', 'Bảng thử');
});
