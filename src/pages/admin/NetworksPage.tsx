import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SelectField, TextField } from '../../components/Field';
import { ConfirmDialog } from '../../components/Modal';
import { PageHeader, Stat } from '../../components/Page';
import { Alert, Empty, ErrorState, Loading, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { usePermission } from '../../features/auth/AuthContext';
import { GridMap } from '../../features/map/GridMap';
import { useGrid, useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { dataApi } from '../../services/api';
import type { ApiError, GridNetwork } from '../../services/types';
import { fmt, fmtDateTime, fmtInt, fmtMonth } from '../../utils/format';

/** S13 - F3.1-F3.3 dựng mạng lưới (quản trị), F3.4 xem mạng lưới trên bản đồ. */
export default function NetworksPage() {
  return <RegionGate title="Mạng lưới ô lưới biển">{({ regionId }) => <Networks key={regionId} regionId={regionId} />}</RegionGate>;
}

function Networks({ regionId }: { regionId: number }) {
  const { is } = usePermission();
  const qc = useQueryClient();
  const toast = useToast();
  const grid = useGrid(regionId);
  const nets = useQuery({ queryKey: ['networks', regionId], queryFn: () => dataApi.networks(regionId), refetchInterval: (q) => (q.state.data?.some((n) => n.status === 'building') ? 1000 : false) });
  const [view, setView] = useState<number | null>(null);
  const [del, setDel] = useState<GridNetwork | null>(null);
  const [conn, setConn] = useState<4 | 8>(4);
  const [h, setH] = useState(2);
  const current = nets.data?.find((n) => n.id === view) ?? nets.data?.find((n) => n.status === 'ready');
  const edges = useQuery({ queryKey: ['edges', current?.id], queryFn: () => dataApi.edges(current!.id), enabled: current?.status === 'ready' });
  const months = useMonths(regionId);
  const [w, setW] = useState({ month: '', alpha: 1, beta: 1, gamma: 0.5 });
  const [wq, setWq] = useState<typeof w | null>(null);
  const weights = useQuery({ queryKey: ['edge-weights', current?.id, wq], queryFn: () => dataApi.edges(current!.id, wq!), enabled: current?.status === 'ready' && wq != null, retry: false });
  const wStats = useMemo(() => {
    const ws = weights.data?.weights;
    if (!ws?.length) return null;
    let min = Infinity, max = -Infinity, sum = 0;
    for (const x of ws) { if (x < min) min = x; if (x > max) max = x; sum += x; }
    return { min, max, mean: sum / ws.length, n: ws.length };
  }, [weights.data]);
  const weightMonth = w.month || months.data?.months.at(-1) || '';
  const build = useMutation({ mutationFn: () => dataApi.buildNetwork(regionId, { connectivity: conn, h }), onSuccess: (n) => { qc.invalidateQueries({ queryKey: ['networks'] }); setView(n.id); toast({ tone: 'info', title: `Đang dựng mạng lưới #${n.id}` }); } });
  const remove = useMutation({
    mutationFn: (id: number) => dataApi.deleteNetwork(id),
    onSuccess: (_, id) => { qc.invalidateQueries({ queryKey: ['networks'] }); setDel(null); if (view === id) setView(null); toast({ tone: 'success', title: `Đã xóa mạng lưới #${id}` }); },
    onError: (e) => { setDel(null); toast({ tone: 'error', title: 'Không xóa được mạng lưới', text: (e as Error).message }); },
  });
  const colors = useMemo(() => grid.data?.cells.map(() => '#27273F') ?? null, [grid.data]);
  const submit = (e: FormEvent) => { e.preventDefault(); build.mutate(); };
  return (
    <div className="page">
      <PageHeader overline="Dữ liệu" title="Mạng lưới ô lưới biển" code="F3.1-F3.4" description="Mỗi ô biển hợp lệ là một nút; cạnh nối các ô kề nhau, không nối qua đất liền. DBSCAN cải tiến chỉ lan cụm theo các cạnh này." />
      {is('admin') && (
        <form className="panel row" style={{ alignItems: 'flex-end', marginBottom: 16 }} onSubmit={submit} noValidate aria-label="Dựng mạng lưới">
          <SelectField label="Kiểu lân cận" value={conn} onChange={(e) => setConn(Number(e.target.value) as 4 | 8)}><option value={4}>4 hướng</option><option value={8}>8 hướng</option></SelectField>
          <SelectField label="Số bước tối đa h" value={h} onChange={(e) => setH(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>{x}</option>)}</SelectField>
          <Button type="submit" icon="network" loading={build.isPending}>Dựng mạng lưới</Button>
          {build.isError && <Alert tone="danger">{(build.error as ApiError).errors?.connectivity?.[0] ?? (build.error as ApiError).message}</Alert>}
        </form>
      )}
      <QueryState query={nets} loading={<SkeletonRows cols={6} rows={2} />} isEmpty={(d) => !d.length} empty={<Empty title="Vùng chưa có mạng lưới" text={is('admin') ? 'Dựng mạng lưới ở trên trước khi chạy DBSCAN cải tiến.' : 'Quản trị viên cần dựng mạng lưới trước khi chạy DBSCAN cải tiến.'} />}>
        {(d) => (
          <div className="stack">
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Mạng</th><th>Kiểu lân cận</th><th className="num">h</th><th className="num">Số nút</th><th className="num">Số cạnh</th><th>Trạng thái</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Xem</span></th></tr></thead>
              <tbody>{d.map((n) => (
                <tr key={n.id} style={n.id === current?.id ? { background: 'var(--color-primary-subtle)' } : undefined}>
                  <td className="mono">#{n.id}</td><td>{n.connectivity} hướng</td><td className="num">{n.h}</td><td className="num">{fmtInt(n.node_count)}</td><td className="num">{fmtInt(n.edge_count)}</td>
                  <td>{n.status === 'ready' ? <Badge tone="success">Sẵn sàng</Badge> : n.status === 'building' ? <Badge tone="warning">Đang dựng</Badge> : <span title={n.message ?? undefined}><Badge tone="danger">Lỗi</Badge></span>}</td>
                  <td className="text-small">{fmtDateTime(n.created_at)}</td>
                  <td className="actions">
                    <Button variant="secondary" compact disabled={n.status !== 'ready'} onClick={() => setView(n.id)} aria-pressed={n.id === current?.id}>Xem trên bản đồ</Button>
                    {is('admin') && n.status !== 'building' && <>{' '}<Button variant="ghost" compact iconOnly icon="trash" onClick={() => setDel(n)}>{`Xóa mạng lưới ${n.id}`}</Button></>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            {current && (
              <div className="grid-2 grid-main-side" style={{ alignItems: 'start' }}>
                <section className="panel" style={{ padding: 0 }} aria-label={`Bản đồ mạng lưới ${current.id}`}>
                  <div className="map-box" style={{ height: 460 }}>
                    {edges.isError ? <ErrorState error={edges.error} /> : grid.data && edges.data ? <GridMap grid={grid.data} colors={colors} edges={edges.data.edges} label={`Mạng lưới ${current.id}`} /> : <Loading label="Đang tải cạnh..." />}
                  </div>
                </section>
                <div className="stack">
                  <Stat label="Số nút" value={fmtInt(current.node_count)} />
                  <Stat label="Số cạnh (hiển thị)" value={edges.data ? fmtInt(edges.data.edges.length) : '…'} />
                  <Stat label="Bậc trung bình" value={edges.data?.degree_avg ?? '…'} hint="Số cạnh trung bình mỗi nút" />
                  <Stat label="Nút cô lập" value={fmtInt(edges.data?.isolated_count ?? current.isolated_count)} hint="Ô biển không nối được ô kề nào" />
                  <form className="panel stack" aria-label="Xem trọng số cạnh F3.3" onSubmit={(e) => { e.preventDefault(); setWq({ ...w, month: weightMonth }); }} noValidate>
                    <b style={{ fontSize: 14 }}>Trọng số cạnh theo tháng <span className="mono text-muted">F3.3</span></b>
                    <SelectField label="Tháng" value={weightMonth} onChange={(e) => setW({ ...w, month: e.target.value })}>
                      {months.data?.months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
                    </SelectField>
                    <div className="grid-3">
                      <TextField label="α (nhiệt độ)" type="number" step="0.1" min={0} value={w.alpha} onChange={(e) => setW({ ...w, alpha: Number(e.target.value) })} />
                      <TextField label="β (độ mặn)" type="number" step="0.1" min={0} value={w.beta} onChange={(e) => setW({ ...w, beta: Number(e.target.value) })} />
                      <TextField label="γ (dòng chảy)" type="number" step="0.1" min={0} max={10} value={w.gamma} onChange={(e) => setW({ ...w, gamma: Number(e.target.value) })} />
                    </div>
                    <Button type="submit" variant="secondary" compact loading={weights.isFetching}>Tính trọng số</Button>
                    {weights.isError && <Alert tone="danger">{(weights.error as ApiError).message}</Alert>}
                    {wStats && <p className="text-small">{fmtInt(wStats.n)} cạnh · nhỏ nhất {fmt(wStats.min, 3)} · trung bình {fmt(wStats.mean, 3)} · lớn nhất {fmt(wStats.max, 3)}</p>}
                  </form>
                  <p className="text-small text-muted">w = exp(-α·ΔT² - β·ΔS²)·(1 + γ·|cos θ|), ΔT, ΔS chuẩn hóa theo tháng; θ là góc giữa dòng chảy và hướng cạnh. Khoảng cách cạnh (km) lưu khi dựng; trọng số tính lúc chạy.</p>
                </div>
              </div>
            )}
          </div>
        )}
      </QueryState>
      <ConfirmDialog open={del != null} title={`Xóa mạng lưới #${del?.id}?`} confirmLabel="Xóa mạng lưới" danger loading={remove.isPending}
        message="Xóa mạng lưới cùng toàn bộ cạnh. Mạng lưới đã được lần chạy nào dùng thì không xóa được (để tái lập kết quả): xóa các lần chạy, lô đó trước."
        onConfirm={() => remove.mutate(del!.id)} onClose={() => setDel(null)} />
    </div>
  );
}
