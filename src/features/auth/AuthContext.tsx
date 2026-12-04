import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Loading } from '../../components/States';
import { authApi } from '../../services/api';
import type { ApiError, Me, Role } from '../../services/types';

interface AuthCtx { me: Me | null; loading: boolean; login: (email: string, password: string) => Promise<Me>; logout: () => Promise<void>; refresh: () => Promise<void> }
const Ctx = createContext<AuthCtx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['me'],
    queryFn: () => authApi.me().catch((e: ApiError) => { if (e.status === 401) return null; throw e; }),
    staleTime: 60_000,
  });
  const value: AuthCtx = {
    me: q.data ?? null,
    loading: q.isPending,
    login: async (email, password) => { const me = await authApi.login(email, password); qc.setQueryData(['me'], me); return me; },
    logout: async () => { await authApi.logout(); qc.clear(); qc.setQueryData(['me'], null); },
    refresh: () => qc.refetchQueries({ queryKey: ['me'] }),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Ẩn/hiện giao diện theo vai trò. Chỉ là UX: quyền thật luôn kiểm ở API (architecture §8). */
export function usePermission() {
  const { me } = useAuth();
  return { is: (...roles: Role[]) => Boolean(me && roles.includes(me.role)) };
}

export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading label="Đang kiểm tra phiên đăng nhập..." />;
  if (!me) return <Navigate to={`/dang-nhap?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (me.must_change_password && loc.pathname !== '/doi-mat-khau') return <Navigate to="/doi-mat-khau?batbuoc=1" replace />;
  if (roles && !roles.includes(me.role)) return <Navigate to="/khong-co-quyen" replace />;
  return <>{children}</>;
}

export const homeFor = (role: Role) => (role === 'admin' ? '/app/quan-tri/vung' : '/app/chay');
