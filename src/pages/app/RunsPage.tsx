import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge, StatusBadge } from '../../components/Badge';
import { ButtonLink } from '../../components/Button';
import { Checkbox, SelectField } from '../../components/Field';
import { PageHeader, Pagination } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { usePermission } from '../../features/auth/AuthContext';
import { useMonths } from '../../features/map/useMapData';
import { runApi } from '../../services/api';
import { useRegion } from '../../store/RegionContext';
import { fmt, fmtDateTime, fmtMonth, fmtMs, fmtPct, METHOD_LABEL, RUN_STATUS } from '../../utils/format';

/** S07 - F4.7 danh sách lần chạy, lọc theo thuật toán, tháng, người chạy, trạng thái. */
export default function RunsPage() {
  const { is } = usePermission();
  const [sp, setSp] = useSearchParams();
  const { regionId, region } = useRegion();
  const months = useMonths(regionId);
  const [page, setPage] = useState(1);
  const f = { region_id: regionId, method: sp.get('method') ?? '', month: sp.get('month') ?? '', status: sp.get('status') ?? '', mine: sp.get('mine') === '1' };
  const set = (k: string, v: string) => { setPage(1); setSp((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true }); };
  const q = useQuery({
    queryKey: ['runs', f, page], queryFn: () => runApi.list({ ...f, page, per_page: 20 }), placeholderData: (p) => p,
    refetchInterval: (qq) => (qq.state.data?.data.some((r) => r.status === 'queued' || r.status === 'running') ? 2000 : false),
  });
  const filtered = Boolean(f.method || f.month || f.status || f.mine);
  const noData = region && !region.has_data;
  return (
    <div className="page">
      <PageHeader overline={is('admin') ? 'Quản trị' : 'Nghiên cứu'} title="Lịch sử lần chạy" code="F4.7" description="Xem lại tham số, chỉ số và bản đồ cụm; chạy lại với cấu hình đã chỉnh; xóa lần chạy của mình (không xóa được bản đã công bố)."
        actions={is('researcher') ? <ButtonLink to="/app/chay" icon="plus">Lần chạy mới</ButtonLink> : undefined} />
      <div className="section-band row" style={{ alignItems: 'flex-end', marginBottom: 16 }} role="search" aria-label="Lọc lần chạy">
        <SelectField label="Thuật toán" value={f.method} onChange={(e) => set('method', e.target.value)}>
          <option value="">Tất cả</option>{(['baseline', 'spatial', 'network', 'network_adaptive'] as const).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
        </SelectField>
        <SelectField label="Tháng" value={f.month} onChange={(e) => set('month', e.target.value)}>
          <option value="">Tất cả</option>{months.data?.months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
        </SelectField>
        <SelectField label="Trạng thái" value={f.status} onChange={(e) => set('status', e.target.value)}>
          <option value="">Tất cả</option>{Object.entries(RUN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </SelectField>
        {is('researcher') && <Checkbox label="Chỉ của tôi" checked={f.mine} onChange={(e) => set('mine', e.target.checked ? '1' : '')} />}
      </div>
      <QueryState query={q} loading={<SkeletonRows rows={8} cols={8} />} isEmpty={(d) => !d.data.length}
        empty={<Empty title={filtered ? 'Không có lần chạy khớp bộ lọc' : `Vùng ${region?.name ?? ''} chưa có lần chạy nào`} text={filtered ? 'Bỏ bớt điều kiện lọc để xem thêm.' : noData ? 'Vùng chưa có dữ liệu nên chưa chạy được thuật toán. Chọn vùng khác ở ô Vùng làm việc.' : undefined}
          action={is('researcher') && !filtered && !noData ? <ButtonLink to="/app/chay">Tạo lần chạy đầu tiên</ButtonLink> : undefined} />}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>Thuật toán</th><th>Tháng</th><th className="num">ε / MinPts</th><th className="num">Số cụm</th><th className="num">Silhouette</th><th className="num">Nhiễu</th><th className="num">Thời gian</th><th>Trạng thái</th><th>Người chạy</th><th>Tạo lúc</th></tr></thead>
                <tbody>
                  {d.data.map((r) => (
                    <tr key={r.id}>
                      <td><Link to={`/app/lan-chay/${r.id}`} className="mono">#{r.id}</Link></td>
                      <td>{METHOD_LABEL[r.method]}{r.batch_id && <span className="text-small text-muted"> · lô #{r.batch_id}</span>}</td>
                      <td>{fmtMonth(r.month)}</td>
                      <td className="num">{fmt(r.eps)} / {r.min_pts}</td>
                      <td className="num">{r.n_clusters ?? '-'}</td>
                      <td className="num">{fmt(r.silhouette, 3)}</td>
                      <td className="num">{fmtPct(r.noise_ratio)}</td>
                      <td className="num">{fmtMs(r.runtime_ms)}</td>
                      <td><div className="row" style={{ gap: 4 }}><StatusBadge map={RUN_STATUS} value={r.status} />{r.is_published && <Badge tone="info">Đã công bố</Badge>}</div></td>
                      <td className="text-small">{r.user_name}</td>
                      <td className="text-small">{fmtDateTime(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
