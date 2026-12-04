import type { ReactNode } from 'react';
import { ButtonLink } from '../../components/Button';
import { Empty, ErrorState, Loading } from '../../components/States';
import type { DatasetVersion, Region } from '../../services/types';
import { useRegion, useVersions } from '../../store/RegionContext';
import { usePermission } from '../auth/AuthContext';

/** Chỉ hiển thị nội dung khi vùng làm việc đã có phiên bản dữ liệu đang dùng. */
export function RegionGate({ children, title }: { title?: string; children: (ctx: { regionId: number; region: Region; version: DatasetVersion }) => ReactNode }) {
  const { regionId, region, loading } = useRegion();
  const { is } = usePermission();
  const versions = useVersions(regionId);
  if (loading || (regionId != null && versions.isPending)) return <Loading />;
  if (versions.isError) return <ErrorState error={versions.error} onRetry={() => versions.refetch()} />;
  if (!region || !regionId) return <Empty title="Chưa có vùng nghiên cứu" />;
  if (!versions.active) {
    return (
      <div className="page">
        {title && <h2 style={{ marginBottom: 8 }}>{title}</h2>}
        <Empty title={`Vùng ${region.name} chưa có dữ liệu`} text="Chọn vùng khác ở ô Vùng làm việc, hoặc nhập dữ liệu cho vùng này (F2.3) rồi kích hoạt một phiên bản dữ liệu."
          action={is('admin') ? <ButtonLink to="/app/quan-tri/vung">Đến Vùng và dữ liệu</ButtonLink> : <p className="text-small">Liên hệ quản trị viên để nhập dữ liệu.</p>} />
      </div>
    );
  }
  return <>{children({ regionId, region, version: versions.active })}</>;
}
