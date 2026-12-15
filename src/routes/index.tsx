import { lazy, Suspense, type ComponentType } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { Loading } from '../components/States';
import { homeFor, RequireAuth, STAFF, useAuth } from '../features/auth/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { ForbiddenPage, NotFoundPage } from '../pages/StatusPages';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const p = (f: () => Promise<{ default: ComponentType<any> }>) => { const C = lazy(f); return <Suspense fallback={<Loading />}><C /></Suspense>; };

const MapPage = () => p(() => import('../pages/public/MapPage'));
const CompareMapsPage = () => p(() => import('../pages/public/CompareMapsPage'));
const PublicComparison = () => p(() => import('../pages/public/ComparisonPage'));
const InternalComparison = () => p(() => import('../pages/public/ComparisonPage').then((m) => ({ default: () => <m.default internal /> })));

function AppIndex() {
  const { me } = useAuth();
  return me ? <Navigate to={homeFor(me.role)} replace /> : null;
}

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <MapPage /> },
      { path: 'so-sanh-ban-do', element: <CompareMapsPage /> },
      { path: 'so-sanh', element: <PublicComparison /> },
      { path: 'dang-nhap', element: p(() => import('../pages/auth/LoginPage')) },
      { path: 'doi-mat-khau', element: <RequireAuth>{p(() => import('../pages/auth/ChangePasswordPage'))}</RequireAuth> },
      { path: 'khong-co-quyen', element: <ForbiddenPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: 'app',
    element: <RequireAuth roles={STAFF}><AppLayout /></RequireAuth>,
    children: [
      { index: true, element: <AppIndex /> },
      { path: 'chay', element: <RequireAuth roles={['researcher']}>{p(() => import('../pages/app/RunConfigPage'))}</RequireAuth> },
      { path: 'lo', element: <RequireAuth roles={['researcher']}>{p(() => import('../pages/app/BatchesPage'))}</RequireAuth> },
      { path: 'lan-chay', element: p(() => import('../pages/app/RunsPage')) },
      { path: 'lan-chay/:id', element: p(() => import('../pages/app/RunDetailPage')) },
      { path: 'mau-cau-hinh', element: <RequireAuth roles={['researcher']}>{p(() => import('../pages/app/TemplatesPage'))}</RequireAuth> },
      { path: 'so-sanh', element: <InternalComparison /> },
      { path: 'on-dinh', element: p(() => import('../pages/app/StabilityPage')) },
      { path: 'bao-cao', element: <RequireAuth roles={['researcher']}>{p(() => import('../pages/app/ReportsPage'))}</RequireAuth> },
      { path: 'du-lieu', element: p(() => import('../pages/app/DataStatsPage')) },
      { path: 'mang-luoi', element: p(() => import('../pages/admin/NetworksPage')) },
      { path: 'thong-bao', element: p(() => import('../pages/app/NotificationsPage')) },
      { path: 'quan-tri/vung', element: <RequireAuth roles={['admin']}>{p(() => import('../pages/admin/RegionsPage'))}</RequireAuth> },
      { path: 'quan-tri/cong-bo', element: <RequireAuth roles={['admin']}>{p(() => import('../pages/admin/PublishPage'))}</RequireAuth> },
      { path: 'quan-tri/tai-khoan', element: <RequireAuth roles={['admin']}>{p(() => import('../pages/admin/UsersPage'))}</RequireAuth> },
      { path: 'quan-tri/nhat-ky', element: <RequireAuth roles={['admin']}>{p(() => import('../pages/admin/AuditLogPage'))}</RequireAuth> },
      { path: 'quan-tri/phan-hoi', element: <RequireAuth roles={['admin']}>{p(() => import('../pages/admin/FeedbacksPage'))}</RequireAuth> },
      { path: 'quan-tri/hang-doi', element: <RequireAuth roles={['admin']}>{p(() => import('../pages/admin/QueuesPage'))}</RequireAuth> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
