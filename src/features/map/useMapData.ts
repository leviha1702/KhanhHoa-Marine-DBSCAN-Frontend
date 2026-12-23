import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { publicApi, runApi, workspaceDataApi } from '../../services/api';
import { USE_MOCK } from '../../services/client';
import type { Method } from '../../services/types';

const forever = { staleTime: Infinity, gcTime: 30 * 60_000 };

/**
 * BUG-R2-26 (N-05): API công khai chỉ trả dữ liệu gốc của vùng đã công bố. Nhà nghiên cứu, quản trị (đã đổi mật khẩu tạm)
 * đọc qua /regions/{id}/... để làm việc với cả vùng chưa công bố. Chế độ dữ liệu mẫu giữ đường công khai.
 */
export function useDataSource() {
  const { me } = useAuth();
  const workspace = !USE_MOCK && !!me && me.role !== 'viewer' && !me.must_change_password;
  return { scope: workspace ? 'ws' : 'pub', api: workspace ? workspaceDataApi : publicApi } as const;
}

export const useRegions = () => useQuery({ queryKey: ['public', 'regions'], queryFn: publicApi.regions, ...forever });
export const useGrid = (regionId: number | null) => {
  const src = useDataSource();
  return useQuery({ queryKey: ['public', 'grid', regionId, src.scope], queryFn: () => src.api.grid(regionId!), enabled: regionId != null, ...forever });
};
export const useMonths = (regionId: number | null) => {
  const src = useDataSource();
  return useQuery({ queryKey: ['public', 'months', regionId, src.scope], queryFn: () => src.api.months(regionId!), enabled: regionId != null, staleTime: 60_000 });
};
export const useValues = (regionId: number | null, month: string | null) => {
  const src = useDataSource();
  return useQuery({ queryKey: ['public', 'values', regionId, month, src.scope], queryFn: () => src.api.values(regionId!, month!), enabled: regionId != null && !!month, ...forever, placeholderData: (p) => p });
};
export const usePublishedClusters = (regionId: number | null, month: string | null, method: Method, enabled = true) =>
  useQuery({ queryKey: ['public', 'clusters', regionId, month, method], queryFn: () => publicApi.clusters(regionId!, month!, method), enabled: enabled && regionId != null && !!month, staleTime: 60_000, retry: false, placeholderData: (p) => p });
export const useRunLabels = (runId: number | null) =>
  useQuery({ queryKey: ['run-labels', runId], queryFn: () => runApi.labels(runId!), enabled: runId != null, retry: false });
