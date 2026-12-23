import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Button } from '../../components/Button';
import { Alert, Loading } from '../../components/States';
import { authApi } from '../../services/api';
import { USE_MOCK } from '../../services/client';
import type { ApiError, Me, Role } from '../../services/types';

interface AuthCtx { me: Me | null; loading: boolean; busy: boolean; login: (email: string, password: string) => Promise<Me>; logout: () => Promise<void>; forget: () => void; refresh: () => Promise<void> }
const Ctx = createContext<AuthCtx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['me'],
    queryFn: () => (USE_MOCK ? authApi.me().catch((e: ApiError) => { if (e.status === 401) return null; throw e; }) : authApi.session().then((s) => s.user)),
    staleTime: 60_000,
    // BUG-R3-17: 429 (giới hạn tần suất) hoặc 5xx là máy chủ bận, không phải "chưa đăng nhập": thử lại vài lần
    retry: (n, e) => n < 2 && transient(e),
    retryDelay: (n) => 400 * 2 ** n,
  });
  // Không dùng qc.clear(): nó xóa cả truy vấn ['me'] đang được useQuery ở trên theo dõi, giao diện sẽ giữ người dùng cũ.
  const reset = () => { qc.setQueryData(['me'], null); qc.removeQueries({ predicate: (x) => x.queryKey[0] !== 'me' }); };
  const value: AuthCtx = {
    me: q.data ?? null,
    loading: q.isPending,
    busy: q.isError && q.data === undefined && transient(q.error),
    login: async (email, password) => { const me = await authApi.login(email, password); qc.setQueryData(['me'], me); return me; },
    logout: async () => { try { await authApi.logout(); } finally { reset(); } },
    forget: reset,
    refresh: () => qc.refetchQueries({ queryKey: ['me'] }),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

const transient = (e: unknown) => { const s = (e as ApiError | null)?.status ?? 0; return s === 429 || s >= 500; };

/** Ẩn/hiện giao diện theo vai trò. Chỉ là UX: quyền thật luôn kiểm ở API (architecture §8). */
export function usePermission() {
  const { me } = useAuth();
  return { is: (...roles: Role[]) => Boolean(me && roles.includes(me.role)) };
}

export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { me, loading, busy, refresh } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading label="Đang kiểm tra phiên đăng nhập..." />;
  if (busy) return (
    <div className="page stack">
      <Alert tone="warning" announce>Chưa kiểm tra được phiên đăng nhập: máy chủ đang bận. Thử lại sau giây lát.</Alert>
      <div><Button onClick={() => { void refresh(); }}>Thử lại</Button></div>
    </div>
  );
  // Trang đổi mật khẩu không làm next: sau khi đổi, máy chủ đăng xuất mọi phiên và người dùng về trang chủ của vai trò.
  if (!me) return <Navigate to={loc.pathname === '/doi-mat-khau' ? '/dang-nhap' : `/dang-nhap?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (me.must_change_password && loc.pathname !== '/doi-mat-khau') return <Navigate to="/doi-mat-khau?batbuoc=1" replace />;
  if (roles && !roles.includes(me.role)) return <Navigate to="/khong-co-quyen" replace />;
  return <>{children}</>;
}

/** Trang đầu sau đăng nhập. Người xem không có khu nội bộ. */
export const homeFor = (role: Role) =>
  role === 'admin' ? '/app/quan-tri/vung' : role === 'researcher' ? '/app/chay' : '/';

/** Trang sau đăng nhập: chỉ nhận đường dẫn nội bộ mà vai trò được vào, còn lại về trang chủ của vai trò. */
export function nextFor(role: Role, next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return homeFor(role);
  if (role === 'viewer' && next.startsWith('/app')) return homeFor(role);
  if (role !== 'admin' && next.startsWith('/app/quan-tri')) return homeFor(role);
  return next;
}

/** Vai trò được vào khu nghiên cứu và quản trị (/app). */
export const STAFF: Role[] = ['researcher', 'admin'];
