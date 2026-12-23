import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SelectField } from '../../components/Field';
import { PageHeader, Pagination, Stat } from '../../components/Page';
import { Empty, ErrorState, QueryState, SkeletonRows } from '../../components/States';
import { useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { dataApi } from '../../services/api';
import { fmt, fmtInt, fmtMonth, monthRange } from '../../utils/format';

/** S11 - F2.5 bảng dữ liệu lọc theo tháng; số ô hợp lệ, min, max, trung bình, độ lệch chuẩn. */
export default function DataStatsPage() {
  return <RegionGate title="Dữ liệu và thống kê">{({ regionId, version }) => <DataStats key={regionId} regionId={regionId} versionId={version.id} />}</RegionGate>;
}

function DataStats({ regionId, versionId }: { regionId: number; versionId: number }) {
  const months = useMonths(regionId);
  const versions = useQuery({ queryKey: ['versions', regionId], queryFn: () => dataApi.versions(regionId) });
  const [version, setVersion] = useState(versionId);
  const [picked, setPicked] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  // KT-TH-07: tháng theo phiên bản đang chọn (phiên bản lưu trữ có khoảng tháng riêng); /public/.../months chỉ có phiên bản đang dùng.
  const selected = versions.data?.find((v) => v.id === version);
  const list = selected && !selected.is_active ? monthRange(selected.period_from, selected.period_to) : months.data?.months ?? [];
  const month = picked && list.includes(picked) ? picked : list[list.length - 1] ?? '';
  const stats = useQuery({ queryKey: ['stats', version, month], queryFn: () => dataApi.stats(version, month), enabled: !!month });
  const rows = useQuery({ queryKey: ['observations', version, month, page], queryFn: () => dataApi.observations(version, month, page), enabled: !!month, placeholderData: (p) => p });
  return (
    <div className="page">
      <PageHeader overline="Dữ liệu" title="Dữ liệu và thống kê" code="F2.5" description="Số đo tầng mặt theo tháng của phiên bản dữ liệu (GLORYS12V1, lưới 1/12°)." />
      <div className="section-band row" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
        <SelectField label="Phiên bản dữ liệu" value={version} onChange={(e) => { setVersion(Number(e.target.value)); setPage(1); }}>
          {versions.data?.map((v) => <option key={v.id} value={v.id}>{v.code}{v.is_active ? ' (đang dùng)' : ''}</option>)}
        </SelectField>
        <SelectField label="Tháng" value={month} onChange={(e) => { setPicked(e.target.value); setPage(1); }}>
          {list.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
        </SelectField>
      </div>
      {stats.isError ? <ErrorState error={stats.error} onRetry={() => stats.refetch()} /> : (
        <div className="grid-4" style={{ marginBottom: 16 }} aria-busy={stats.isPending}>
          <Stat label="Số ô hợp lệ" value={stats.data ? fmtInt(stats.data.valid_cells) : '…'} />
          <Stat label="Nhiệt độ min - max (°C)" value={stats.data ? `${fmt(stats.data.t.min)} - ${fmt(stats.data.t.max)}` : '…'} hint={stats.data ? `TB ${fmt(stats.data.t.mean)} · độ lệch chuẩn ${fmt(stats.data.t.std)}` : undefined} />
          <Stat label="Độ mặn min - max (PSU)" value={stats.data ? `${fmt(stats.data.s.min)} - ${fmt(stats.data.s.max)}` : '…'} hint={stats.data ? `TB ${fmt(stats.data.s.mean)} · độ lệch chuẩn ${fmt(stats.data.s.std)}` : undefined} />
          <Stat label="Tháng" value={month ? fmtMonth(month) : '…'} />
        </div>
      )}
      <QueryState query={rows} loading={<SkeletonRows rows={10} cols={8} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Không có số đo cho tháng này" />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th className="num">Ô</th><th className="num">Hàng</th><th className="num">Cột</th><th className="num">Vĩ độ</th><th className="num">Kinh độ</th><th className="num">Nhiệt độ (°C)</th><th className="num">Độ mặn (PSU)</th><th className="num">uo, vo (m/s)</th></tr></thead>
              <tbody>{d.data.map((o) => (
                <tr key={o.cell_id}><td className="num">{o.cell_id}</td><td className="num">{o.row}</td><td className="num">{o.col}</td><td className="num">{fmt(o.lat, 4)}</td><td className="num">{fmt(o.lon, 4)}</td>
                  <td className="num">{fmt(o.t)}</td><td className="num">{fmt(o.s)}</td><td className="num">{fmt(o.u, 3)}, {fmt(o.v, 3)}</td></tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
