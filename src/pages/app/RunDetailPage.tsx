import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { PngButton } from '../../components/PngButton';
import { useNavigate, useParams } from 'react-router';
import { Badge, StatusBadge } from '../../components/Badge';
import { Button, ButtonLink } from '../../components/Button';
import { ConfirmDialog } from '../../components/Modal';
import { PageHeader, Stat } from '../../components/Page';
import { Alert, ErrorState, Loading } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../features/auth/AuthContext';
import { clusterColor } from '../../features/map/colors';
import { GridMap } from '../../features/map/GridMap';
import { ClusterLegend } from '../../features/map/Legend';
import { useGrid, useRunLabels, useValues } from '../../features/map/useMapData';
import { runApi } from '../../services/api';
import { isAvailable } from '../../services/client';
import { fmt, fmtDateTime, fmtInt, fmtMonth, fmtMs, fmtPct, METHOD_CODE, METHOD_LABEL, RUN_STATUS } from '../../utils/format';

const TsChart = lazy(() => import('../../features/charts/TsChart'));

/** Tính lại chỉ số theo yêu cầu (F5.1, POST /runs/{id}/metrics) làm ở đợt sau. */
const CAN_RECOMPUTE = isAvailable('POST', '/runs/0/metrics');

/** S07 chi tiết - F4.7 xem lại, chạy lại, xóa; F5.1 bộ chỉ số. */
export default function RunDetailPage() {
  const id = Number(useParams().id);
  const { me } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [del, setDel] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const mapRef = useRef<HTMLElement>(null);
  const tsRef = useRef<HTMLElement>(null);
  const run = useQuery({ queryKey: ['run', id], queryFn: () => runApi.get(id), refetchInterval: (q) => (q.state.data && ['queued', 'running'].includes(q.state.data.status) ? 1000 : false) });
  const done = run.data?.status === 'done';
  const labels = useRunLabels(done ? id : null);
  const grid = useGrid(run.data?.region_id ?? null);
  // F6.9: giá trị T, S cùng thứ tự ô với nhãn (lưới công khai của vùng)
  const values = useValues(done ? run.data?.region_id ?? null : null, done ? run.data?.month ?? null : null);
  const colors = useMemo(() => labels.data?.labels.map(clusterColor) ?? null, [labels.data]);
  const remove = useMutation({
    mutationFn: () => runApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['runs'] }); toast({ tone: 'success', title: `Đã xóa lần chạy #${id}` }); nav('/app/lan-chay'); },
    onError: (e) => { setDel(false); toast({ tone: 'error', title: 'Không xóa được', text: (e as Error).message }); },
  });
  const recompute = useMutation({ mutationFn: () => runApi.recompute(id), onSuccess: () => toast({ tone: 'info', title: 'Đã yêu cầu tính lại chỉ số', text: 'Job tính chỉ số đã vào hàng đợi.' }) });

  if (run.isPending) return <div className="page"><Loading /></div>;
  if (run.isError) return <div className="page"><ErrorState error={run.error} onRetry={() => run.refetch()} /></div>;
  const r = run.data;
  const mine = me?.id === r.user_id;
  return (
    <div className="page">
      <PageHeader overline={`Lần chạy #${r.id}`} title={`${METHOD_LABEL[r.method]} · ${fmtMonth(r.month)}`} code={METHOD_CODE[r.method]}
        description={<>Chạy bởi {r.user_name} lúc {fmtDateTime(r.created_at)}{r.batch_id ? ` trong lô #${r.batch_id}` : ''}.</>}
        actions={<>
          <StatusBadge map={RUN_STATUS} value={r.status} />{r.is_published && <Badge tone="info">Đã công bố</Badge>}
          {me?.role === 'researcher' && <ButtonLink variant="secondary" icon="refresh" to={`/app/chay?tu-lan-chay=${r.id}`}>Chạy lại</ButtonLink>}
          {me?.role === 'researcher' && done && CAN_RECOMPUTE && <Button variant="ghost" onClick={() => recompute.mutate()} loading={recompute.isPending}>Tính lại chỉ số</Button>}
          {mine && <Button variant="danger" icon="trash" disabled={r.is_published} title={r.is_published ? 'Lần chạy đã công bố, không xóa được' : undefined} onClick={() => setDel(true)}>Xóa</Button>}
        </>} />
      {r.status === 'failed' && <Alert tone="danger">{r.message ?? 'Lần chạy bị lỗi.'} Chi tiết lỗi ghi trong nhật ký máy chủ.</Alert>}
      {r.status === 'done' && r.message && <Alert tone="warning">{r.message}</Alert>}
      {(r.status === 'queued' || r.status === 'running') && <Alert tone="info">{r.status === 'queued' ? 'Đang chờ trong hàng đợi...' : 'Đang chạy thuật toán và tính chỉ số...'} Trang tự cập nhật.</Alert>}
      <div className="grid-4" style={{ margin: '16px 0' }}>
        <Stat label="Số cụm" value={r.n_clusters ?? '-'} />
        <Stat label="Silhouette (cao hơn tốt hơn)" value={fmt(r.silhouette, 3)} />
        <Stat label="Davies-Bouldin (thấp hơn tốt hơn)" value={fmt(r.davies_bouldin, 3)} />
        <Stat label="Tỷ lệ nhiễu" value={fmtPct(r.noise_ratio)} />
        <Stat label="Số mảnh không gian / cụm" value={fmt(r.spatial_fragments, 2)} hint="1 = mỗi cụm liền một khối" />
        <Stat label="Độ lệch trong cụm (thấp hơn tốt hơn)" value={fmt(r.within_cluster_sd, 2)} hint="Độ lệch chuẩn nhiệt độ, độ mặn (chuẩn hóa) quanh tâm cụm" />
        <Stat label="Cụm lớn nhất" value={fmtPct(r.largest_cluster_ratio)} hint="Gần 100% = gần như cả vùng là một cụm" />
        <Stat label="ARI với tháng trước" value={fmt(r.ari_prev_month, 3)} />
        <Stat label="Thời gian chạy" value={fmtMs(r.runtime_ms)} />
        <Stat label="Tham số" value={<span style={{ fontSize: 14 }}>ε {fmt(r.eps)} · MinPts {r.min_pts}{r.delta != null ? ` · Δ ${fmt(r.delta, 2)}` : ''}</span>} hint={`Trọng số T/S/không gian: ${r.w_t}/${r.w_s}/${r.w_x}${r.network_id ? ` · mạng #${r.network_id}` : ''}`} />
      </div>
      <div className="grid-2 grid-main-side" style={{ alignItems: 'start' }}>
        <section className="panel" aria-label="Bản đồ cụm" style={{ padding: 0, position: 'relative' }} ref={mapRef}>
          {done && <div style={{ position: 'absolute', right: 8, top: 8, zIndex: 500 }}><PngButton target={mapRef} filename={`ban-do-cum-lan-chay-${r.id}`} background="#14161f" label="Tải PNG bản đồ" /></div>}
          <div className="map-box" style={{ height: 460 }}>
            {!done ? <div className="map-state"><div style={{ padding: 16 }}><p className="text-muted">Bản đồ cụm hiển thị khi lần chạy hoàn thành.</p></div></div>
              : grid.data && colors ? <GridMap grid={grid.data} colors={colors} zones selected={selected} onSelect={setSelected} label={`Bản đồ cụm lần chạy ${r.id}`} /> : labels.isError ? <ErrorState error={labels.error} /> : <Loading />}
          </div>
          {labels.data && <div style={{ padding: 12, background: 'var(--color-map-bg)', color: '#fff' }}><ClusterLegend labels={[...new Set(labels.data.labels)].sort((a, b) => a - b)} /></div>}
        </section>
        <section className="panel" aria-label="Thông tin cụm">
          <h3 style={{ fontSize: 16, marginBottom: 8 }}>Các cụm</h3>
          {!labels.data ? <p className="text-small text-muted">{done ? 'Đang tải...' : 'Chưa có.'}</p> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Cụm</th><th className="num">Số ô</th><th className="num">T TB (°C)</th><th className="num">S TB (PSU)</th></tr></thead>
              <tbody>{labels.data.clusters.map((c) => (
                <tr key={c.label}><td><span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, background: clusterColor(c.label), marginRight: 6 }} />Cụm {c.label + 1}</td>
                  <td className="num">{fmtInt(c.size)}</td><td className="num">{fmt(c.t_mean)}</td><td className="num">{fmt(c.s_mean)}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      </div>
      {labels.data && values.data && (
        <figure className="panel" style={{ margin: '16px 0 0' }} aria-label="Biểu đồ T-S" ref={tsRef}>
          <figcaption className="panel-title"><h3 style={{ fontSize: 16 }}>Biểu đồ T-S <span className="text-muted mono" style={{ fontSize: 13 }}>F6.9</span></h3>
            <span className="text-small text-muted">Mỗi điểm là một ô; bấm một điểm để làm nổi ô trên bản đồ.</span><PngButton target={tsRef} filename={`ts-lan-chay-${r.id}`} /></figcaption>
          <Suspense fallback={<Loading />}><div style={{ height: 320 }}><TsChart values={values.data} labels={labels.data.labels} selected={selected} onSelect={setSelected} /></div></Suspense>
        </figure>
      )}
      <ConfirmDialog open={del} title={`Xóa lần chạy #${r.id}?`} message="Nhãn cụm và chỉ số của lần chạy này sẽ bị xóa. Không hoàn tác được." confirmLabel="Xóa" danger loading={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setDel(false)} />
    </div>
  );
}
