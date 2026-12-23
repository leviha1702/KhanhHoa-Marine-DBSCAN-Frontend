import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Tầng 1 (component) · BUG-R3-17: /auth/session trả 429 (giới hạn tần suất) hoặc 5xx không được coi là "chưa đăng nhập".
const authApi = vi.hoisted(() => ({ session: vi.fn(), login: vi.fn(), logout: vi.fn(), me: vi.fn(), changePassword: vi.fn() }));
vi.mock('../../src/services/api', () => ({ authApi }));

const { AuthProvider, RequireAuth } = await import('../../src/features/auth/AuthContext');
const { apiError } = await import('../../src/services/client');

const ME = { id: 2, email: 'researcher@khdb.test', full_name: 'NC', role: 'researcher', must_change_password: false };

function renderApp() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    { path: '/app', element: <RequireAuth><p>Khu làm việc</p></RequireAuth> },
    { path: '/dang-nhap', element: <p>Trang đăng nhập</p> },
  ], { initialEntries: ['/app'] });
  render(<QueryClientProvider client={qc}><AuthProvider><RouterProvider router={router} /></AuthProvider></QueryClientProvider>);
  return router;
}

beforeEach(() => vi.clearAllMocks());

describe('RequireAuth khi máy chủ bận', () => {
  it('session429_khongChuyenVeDangNhap_baoBanVaThuLaiDuoc', async () => {
    authApi.session.mockRejectedValue(apiError(429, 'Quá nhiều yêu cầu.'));
    const router = renderApp();
    expect(await screen.findByText(/Chưa kiểm tra được phiên đăng nhập/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app');
    expect(screen.queryByText('Trang đăng nhập')).toBeNull();

    authApi.session.mockResolvedValue({ authenticated: true, user: ME });
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Khu làm việc')).toBeInTheDocument();
  });

  it('session429LanDau_thuLaiTuDong_vaoDuocKhuLamViec', async () => {
    authApi.session.mockRejectedValueOnce(apiError(429, 'Quá nhiều yêu cầu.')).mockResolvedValue({ authenticated: true, user: ME });
    const router = renderApp();
    expect(await screen.findByText('Khu làm việc', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app');
  });

  it('chuaDangNhap_vanChuyenVeDangNhap', async () => {
    authApi.session.mockResolvedValue({ authenticated: false, user: null });
    const router = renderApp();
    expect(await screen.findByText('Trang đăng nhập')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dang-nhap');
  });
});
