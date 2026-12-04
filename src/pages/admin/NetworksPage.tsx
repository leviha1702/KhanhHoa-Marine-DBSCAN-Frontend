import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/Field';
import { PageHeader, Stat } from '../../components/Page';
import { Alert, Empty, ErrorState, Loading, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { usePermission } from '../../features/auth/AuthContext';
import { GridMap } from '../../features/map/GridMap';
import { useGrid } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { dataApi } from '../../services/api';
import type { ApiError } from '../../services/types';
import { fmtDateTime, fmtInt } from '../../utils/format';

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
  const [conn, setConn] = useState<4 | 8>(4);
  const [h, setH] = useState(2);
  const current = nets.data?.find((n) => n.id === view) ?? nets.data?.find((n) => n.status === 'ready');
  const edges = useQuery({ queryKey: ['edges', current?.id], queryFn: () => dataApi.edges(current!.id), enabled: current?.status === 'ready' });
  const build = useMutation({ mutationFn: () => dataApi.buildNetwork(regionId, { connectivity: conn, h }), onSuccess: (n) => { qc.invalidateQueries({ queryKey: ['networks'] }); setView(n.id); toast({ tone: 'info', title: `Đang dựng mạng lưới #${n.id}` }); } });
  const colors = useMemo(() => grid.data?.cells.map(() => '#27273F') ?? null, [grid.data]);
  const submit = (e: FormEvent) => { e.preventDefault(); build.mutate(); };
  return (
    <div className="page">
      <PageHeader overline="Dữ liệu" title="Mạng lưới ô lưới biển" code="F3.1-F3.4" description="Mỗi ô biển hợp lệ là một nút; cạnh nối các ô kề nhau, không nối qua đất liền. DBSCAN cải tiến chỉ lan cụm theo các cạnh này." />
      {is('admin') && (
        <form className="panel row" style={{ alignItems: 'flex-end', marginBottom: 16 }} onSubmit={submit} noValidate aria-label="Dựng mạng lưới">
          <SelectField label="Kiểu lân cận" value={conn} onChange={(e) => setConn(Number(e.target.value) as 4 | 8)}><option value={4}>4 hướng</option><option value={8}>8 hướng</option></SelectField>
          <SelectField label="Số bước tối đa h" value={h} onChange={(e) => setH(Number(e.target.value))}>{[1, 2, 3].map((x) => <option key={x} value={x}>{x}</option>)}</SelectField>
          <Button type="submit" icon="network" loading={build.isPending}>Dựng mạng lưới</Button>
          {build.isError && <Alert tone="danger">{(build.error as ApiError).message}</Alert>}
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
                  <td>{n.status === 'ready' ? <Badge tone="success">Sẵn sàng</Badge> : n.status === 'building' ? <Badge tone="warning">Đang dựng</Badge> : <Badge tone="danger">Lỗi</Badge>}</td>
                  <td className="text-small">{fmtDateTime(n.created_at)}</td>
                  <td className="actions"><Button variant="secondary" compact disabled={n.status !== 'ready'} onClick={() => setView(n.id)} aria-pressed={n.id === current?.id}>Xem trên bản đồ</Button></td>
                </tr>
              ))}</tbody>
            </table></div>
            {current && (
              <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', alignItems: 'start' }}>
                <section className="panel" style={{ padding: 0 }} aria-label={`Bản đồ mạng lưới ${current.id}`}>
                  <div className="map-box" style={{ height: 460 }}>
                    {edges.isError ? <ErrorState error={edges.error} /> : grid.data && edges.data ? <GridMap grid={grid.data} colors={colors} edges={edges.data.edges} label={`Mạng lưới ${current.id}`} /> : <Loading label="Đang tải cạnh..." />}
                  </div>
                </section>
                <div className="stack">
                  <Stat label="Số nút" value={fmtInt(current.node_count)} />
                  <Stat label="Số cạnh (hiển thị)" value={edges.data ? fmtInt(edges.data.edges.length) : '…'} />
                  <Stat label="Bậc trung bình" value={edges.data?.degree_avg ?? '…'} hint="Số cạnh trung bình mỗi nút" />
                  <p className="text-small text-muted">Khoảng cách cạnh lưu theo tọa độ hai ô; phần trọng số theo nhiệt độ, độ mặn, dòng chảy tính lúc chạy từng tháng.</p>
                </div>
              </div>
            )}
          </div>
        )}
      </QueryState>
    </div>
  );
}
