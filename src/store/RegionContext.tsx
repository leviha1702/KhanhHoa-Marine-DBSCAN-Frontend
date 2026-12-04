import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { dataApi } from '../services/api';
import type { DatasetVersion, Region } from '../services/types';

/** Vùng làm việc đang chọn trong khu nghiên cứu/quản trị (F2.1: mọi dữ liệu, lần chạy, bản công bố gắn theo vùng). */
interface RegionCtx { regionId: number | null; region: Region | undefined; regions: Region[]; setRegionId: (id: number) => void; loading: boolean }
const Ctx = createContext<RegionCtx>({ regionId: null, region: undefined, regions: [], setRegionId: () => undefined, loading: true });
const KEY = 'khdb-region';

export function RegionProvider({ children }: { children: ReactNode }) {
  const q = useQuery({ queryKey: ['regions'], queryFn: dataApi.regions });
  const [regionId, setId] = useState<number | null>(() => Number(localStorage.getItem(KEY)) || null);
  const regions = q.data ?? [];
  useEffect(() => {
    if (!regions.length) return;
    if (!regions.some((r) => r.id === regionId)) setId((regions.find((r) => r.has_data) ?? regions[0]).id);
  }, [regions, regionId]);
  const setRegionId = (id: number) => { setId(id); localStorage.setItem(KEY, String(id)); };
  return <Ctx.Provider value={{ regionId, region: regions.find((r) => r.id === regionId), regions, setRegionId, loading: q.isPending }}>{children}</Ctx.Provider>;
}

export const useRegion = () => useContext(Ctx);

/** Phiên bản dữ liệu của vùng; active = phiên bản đang dùng. */
export function useVersions(regionId: number | null) {
  const q = useQuery({ queryKey: ['versions', regionId], queryFn: () => dataApi.versions(regionId!), enabled: regionId != null });
  const active: DatasetVersion | undefined = q.data?.find((v) => v.is_active && v.status === 'ready');
  return { ...q, active };
}
