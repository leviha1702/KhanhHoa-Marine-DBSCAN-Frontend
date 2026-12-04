import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/Field';
import { ConfirmDialog } from '../../components/Modal';
import { PageHeader, Pagination } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { runApi } from '../../services/api';
import type { ApiError, ClusteringRun } from '../../services/types';
import { fmt, fmtMonth, fmtPct, METHOD_LABEL } from '../../utils/format';

/** S14 - F4.8 mỗi bộ (vùng, thuật toán, tháng) chỉ một bản công bố; thay bản cũ phải xác nhận. */
export default function PublishPage() {
  return <RegionGate title="Công bố kết quả">{({ regionId }) => <Publish key={regionId} regionId={regionId} />}</RegionGate>;
}

function Publish({ regionId }: { regionId: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const months = useMonths(regionId);
  const [month, setMonth] = useState('2024-12');
  const [method, setMethod] = useState('');
  const [page, setPage] = useState(1);
  const [replace, setReplace] = useState<{ run: ClusteringRun; message: string } | null>(null);
  const [unpub, setUnpub] = useState<ClusteringRun | null>(null);
  const list = useQuery({ queryKey: ['runs', 'publish', regionId, month, method, page], queryFn: () => runApi.list({ region_id: regionId, month, method, status: 'done', page, per_page: 15 }), placeholderData: (p) => p });
  const done = () => { qc.invalidateQueries({ queryKey: ['runs'] }); qc.invalidateQueries({ queryKey: ['public'] }); };
  const publish = useMutation({
    mutationFn: ({ run, confirm }: { run: ClusteringRun; confirm: boolean }) => runApi.publish(run.id, confirm),
    onSuccess: (r) => { done(); setReplace(null); toast({ tone: 'success', title: `Đã công bố lần chạy #${r.id}`, text: `${METHOD_LABEL[r.method]} ${fmtMonth(r.month)} hiện trên trang công khai.` }); },
    onError: (e, v) => { const err = e as ApiError; if (err.status === 409) setReplace({ run: v.run, message: err.message }); else toast({ tone: 'error', title: 'Không công bố được', text: err.message }); },
  });
  const unpublish = useMutation({ mutationFn: (id: number) => runApi.unpublish(id), onSuccess: () => { done(); setUnpub(null); toast({ tone: 'info', title: 'Đã hủy công bố' }); } });
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Công bố kết quả" code="F4.8" description="Chọn lần chạy đã hoàn thành để hiển thị cho Người xem. Mỗi vùng, thuật toán, tháng chỉ có một bản công bố." />
      <div className="section-band row" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
        <SelectField label="Tháng" value={month} onChange={(e) => { setMonth(e.target.value); setPage(1); }}>{months.data?.months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</SelectField>
        <SelectField label="Thuật toán" value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }}>
          <option value="">Tất cả</option>{(['baseline', 'spatial', 'network', 'network_adaptive'] as const).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
        </SelectField>
      </div>
      <QueryState query={list} loading={<SkeletonRows cols={7} />} isEmpty={(d) => !d.data.length} empty={<Empty title={`Chưa có lần chạy hoàn thành cho ${fmtMonth(month)}`} text="Nhà nghiên cứu cần chạy thuật toán cho tháng này trước." />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>#</th><th>Thuật toán</th><th className="num">Số cụm</th><th className="num">Silhouette</th><th className="num">Davies-Bouldin</th><th className="num">Nhiễu</th><th>Người chạy</th><th>Công bố</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>{d.data.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/app/lan-chay/${r.id}`} className="mono">#{r.id}</Link></td><td>{METHOD_LABEL[r.method]}</td>
                  <td className="num">{r.n_clusters}</td><td className="num">{fmt(r.silhouette, 3)}</td><td className="num">{fmt(r.davies_bouldin, 3)}</td><td className="num">{fmtPct(r.noise_ratio)}</td>
                  <td className="text-small">{r.user_name}</td>
                  <td>{r.is_published ? <Badge tone="info">Đang công bố</Badge> : <Badge>Chưa</Badge>}</td>
                  <td className="actions">{r.is_published
                    ? <Button variant="secondary" compact onClick={() => setUnpub(r)}>Hủy công bố</Button>
                    : <Button compact icon="publish" loading={publish.isPending && publish.variables?.run.id === r.id} onClick={() => publish.mutate({ run: r, confirm: false })}>Công bố</Button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
      <ConfirmDialog open={replace != null} title="Thay bản công bố?" message={<>{replace?.message}<br />Bản cũ sẽ bị ẩn khỏi trang công khai, bản #{replace?.run.id} được hiển thị thay.</>}
        confirmLabel="Thay bản công bố" loading={publish.isPending} onConfirm={() => publish.mutate({ run: replace!.run, confirm: true })} onClose={() => setReplace(null)} />
      <ConfirmDialog open={unpub != null} title={`Hủy công bố lần chạy #${unpub?.id}?`} message="Người xem sẽ không thấy kết quả này nữa cho tới khi công bố lại." confirmLabel="Hủy công bố" danger
        loading={unpublish.isPending} onConfirm={() => unpublish.mutate(unpub!.id)} onClose={() => setUnpub(null)} />
    </div>
  );
}
