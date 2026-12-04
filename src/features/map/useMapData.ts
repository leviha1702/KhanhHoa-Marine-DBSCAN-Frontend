import { useQuery } from '@tanstack/react-query';
import { publicApi, runApi } from '../../services/api';
import type { Method } from '../../services/types';

const forever = { staleTime: Infinity, gcTime: 30 * 60_000 };

export const useRegions = () => useQuery({ queryKey: ['public', 'regions'], queryFn: publicApi.regions, ...forever });
export const useGrid = (regionId: number | null) =>
  useQuery({ queryKey: ['public', 'grid', regionId], queryFn: () => publicApi.grid(regionId!), enabled: regionId != null, ...forever });
export const useMonths = (regionId: number | null) =>
  useQuery({ queryKey: ['public', 'months', regionId], queryFn: () => publicApi.months(regionId!), enabled: regionId != null, staleTime: 60_000 });
export const useValues = (regionId: number | null, month: string | null) =>
  useQuery({ queryKey: ['public', 'values', regionId, month], queryFn: () => publicApi.values(regionId!, month!), enabled: regionId != null && !!month, ...forever, placeholderData: (p) => p });
export const usePublishedClusters = (regionId: number | null, month: string | null, method: Method, enabled = true) =>
  useQuery({ queryKey: ['public', 'clusters', regionId, month, method], queryFn: () => publicApi.clusters(regionId!, month!, method), enabled: enabled && regionId != null && !!month, staleTime: 60_000, retry: false, placeholderData: (p) => p });
export const useRunLabels = (runId: number | null) =>
  useQuery({ queryKey: ['run-labels', runId], queryFn: () => runApi.labels(runId!), enabled: runId != null, retry: false });
