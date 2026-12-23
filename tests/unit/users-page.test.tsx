import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// KT-TH-05: form sửa tài khoản không được gửi kèm is_active (tránh ghi đè trạng thái khóa do quản trị viên khác vừa đổi).
const adminApi = vi.hoisted(() => ({ users: vi.fn(), updateUser: vi.fn(), createUser: vi.fn(), resetPassword: vi.fn() }));
const authApi = vi.hoisted(() => ({ session: vi.fn(), login: vi.fn(), logout: vi.fn(), me: vi.fn(), changePassword: vi.fn() }));
vi.mock('../../src/services/api', () => ({ adminApi, authApi }));

const { AuthProvider } = await import('../../src/features/auth/AuthContext');
const { ToastProvider } = await import('../../src/components/Toast');
const { default: UsersPage } = await import('../../src/pages/admin/UsersPage');

const admin = { id: 1, name: 'Quản trị', email: 'admin@khdb.test', role: 'admin', is_active: true, locked_until: null, must_change_password: false, created_at: '2026-12-01T00:00:00Z' };
const target = { id: 7, name: 'Nghiên cứu A', email: 'a@khdb.test', role: 'researcher', is_active: true, locked_until: null, created_at: '2026-12-01T00:00:00Z' };

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}><AuthProvider><ToastProvider><MemoryRouter><UsersPage /></MemoryRouter></ToastProvider></AuthProvider></QueryClientProvider>,
  );
}

beforeEach(() => {
  authApi.session.mockResolvedValue({ authenticated: true, user: admin });
  adminApi.users.mockResolvedValue({ data: [admin, target], page: 1, per_page: 20, total: 2 });
  adminApi.updateUser.mockResolvedValue({ ...target, name: 'Nghiên cứu B' });
});

describe('UsersPage (S15, F1.4)', () => {
  it('suaTen_khongGuiIsActive', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa Nghiên cứu A' }));
    const name = screen.getByLabelText(/Họ tên/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Nghiên cứu B');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await vi.waitFor(() => expect(adminApi.updateUser).toHaveBeenCalled());
    const [id, body] = adminApi.updateUser.mock.calls[0];
    expect(id).toBe(7);
    expect(body).not.toHaveProperty('is_active');
  });

  it('suaTen_chiGuiTruongDaDoi', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa Nghiên cứu A' }));
    const name = screen.getByLabelText(/Họ tên/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Nghiên cứu B');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await vi.waitFor(() => expect(adminApi.updateUser).toHaveBeenCalled());
    expect(adminApi.updateUser.mock.calls[0][1]).toEqual({ name: 'Nghiên cứu B' });
  });

  it('khoaTaiKhoan_chiGuiIsActive', async () => {
    adminApi.updateUser.mockResolvedValue({ ...target, is_active: false });
    renderPage();
    const row = (await screen.findByText('a@khdb.test')).closest('tr')!;
    await userEvent.click(row.querySelector('button.btn-secondary') as HTMLElement);
    await vi.waitFor(() => expect(adminApi.updateUser).toHaveBeenCalledWith(7, { is_active: false }));
  });
});
