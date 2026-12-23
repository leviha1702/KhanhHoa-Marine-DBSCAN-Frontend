import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authApi = vi.hoisted(() => ({
  session: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  me: vi.fn(),
  changePassword: vi.fn(),
}));
vi.mock('../../src/services/api', () => ({ authApi }));

const { AuthProvider } = await import('../../src/features/auth/AuthContext');
const { default: LoginPage } = await import('../../src/pages/auth/LoginPage');

function renderLogin(initial = '/dang-nhap') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/dang-nhap', element: <LoginPage /> },
      { path: '*', element: <p>Trang đích</p> },
    ],
    { initialEntries: [initial] },
  );
  render(<QueryClientProvider client={qc}><AuthProvider><RouterProvider router={router} /></AuthProvider></QueryClientProvider>);
  return router;
}

const user = { id: 2, name: 'NC', email: 'researcher@khdb.test', role: 'researcher', is_active: true, locked_until: null, must_change_password: false, created_at: '' };

beforeEach(() => {
  authApi.session.mockResolvedValue({ authenticated: false, user: null });
});

describe('LoginPage (S04, F1.1)', () => {
  it('login_formTrong_baoLoiVaKhongGoiApi', async () => {
    renderLogin();
    await userEvent.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nhập email và mật khẩu.');
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('login_saiMatKhau_hienThongBaoMayChu', async () => {
    authApi.login.mockRejectedValue(Object.assign(new Error('Email hoặc mật khẩu không đúng. Còn 4 lần thử.'), { status: 422 }));
    renderLogin();
    await userEvent.type(await screen.findByLabelText(/Email/), 'researcher@khdb.test');
    await userEvent.type(screen.getByLabelText(/Mật khẩu/), 'sai');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Còn 4 lần thử');
  });

  it('login_thanhCongCoNextNgoai_veTrangChuVaiTro', async () => {
    authApi.login.mockResolvedValue(user);
    const router = renderLogin('/dang-nhap?next=//evil.example');
    await userEvent.type(await screen.findByLabelText(/Email/), 'researcher@khdb.test');
    await userEvent.type(screen.getByLabelText(/Mật khẩu/), 'dung');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await screen.findByText('Trang đích');
    expect(router.state.location.pathname).toBe('/app/chay');
  });

  it('login_batDoiMatKhau_chuyenTrangDoiMatKhau', async () => {
    authApi.login.mockResolvedValue({ ...user, must_change_password: true });
    const router = renderLogin();
    await userEvent.type(await screen.findByLabelText(/Email/), 'researcher@khdb.test');
    await userEvent.type(screen.getByLabelText(/Mật khẩu/), 'tam');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await screen.findByText('Trang đích');
    expect(router.state.location.pathname + router.state.location.search).toBe('/doi-mat-khau?batbuoc=1');
  });
});
