import { useQuery } from '@tanstack/react-query';
import { Fragment, lazy, Suspense, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/Button';
import { Loading } from '../../components/States';
import { Tabs } from '../../components/Tabs';
import type { CellDetail } from '../../services/api';
import { isAvailable } from '../../services/client';
import type { ClusterResult, Grid, Method, MonthValues } from '../../services/types';
import { fmt, fmtInt, METHOD_LABEL, MAIN_METHODS } from '../../utils/format';
import { mean } from '../../utils/math';
import { clusterColor } from './colors';
import { useDataSource } from './useMapData';

const TsChart = lazy(() => import('../charts/TsChart'));

type Tab = 'cell' | 'cluster' | 'ts';
/** API chi tiết ô (F6.4) thuộc đợt sau: khi chưa có, dựng chi tiết từ lưới và số đo tháng đã tải. */
const CELL_API = isAvailable('GET', '/public/regions/0/cells/0');
const HAS_CLUSTERS = isAvailable('GET', '/public/regions/0/clusters');

/** F6.4 chi tiết ô · F6.5 thông tin cụm · F6.9 biểu đồ T-S. Phím mũi tên chuyển sang ô bên cạnh. */
export function DetailPanel({ grid, regionId, month, values, clusters, method, selected, onSelect, onClose }: {
  grid: Grid; regionId: number; month: string; values: MonthValues | undefined; clusters: ClusterResult | undefined; method: Method;
  selected: number | null; onSelect: (i: number | null) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>(selected != null || !HAS_CLUSTERS ? 'cell' : 'cluster');
  const cellId = selected != null ? grid.cells[selected][0] : null;
  const src = useDataSource();
  const remote = useQuery({ queryKey: ['public', 'cell', regionId, cellId, month, src.scope], queryFn: () => src.api.cell(regionId, cellId!, month), enabled: CELL_API && cellId != null, placeholderData: (p) => p });
  const local: CellDetail | undefined = !CELL_API && selected != null && values ? (() => {
    const [id, row, col, lat, lon] = grid.cells[selected];
    const u = values.u[selected], v = values.v[selected];
    return { id, row, col, lat, lon, month, t: values.t[selected], s: values.s[selected], u, v, speed: Math.hypot(u ?? 0, v ?? 0), labels: {} };
  })() : undefined;
  const cell = CELL_API ? remote : { data: local, isPending: !local, isError: false, error: null };
  const index = new Map(grid.cells.map((c, i) => [`${c[1]},${c[2]}`, i]));
  const move = (e: KeyboardEvent) => {
    if (selected == null) return;
    const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const c = grid.cells[selected];
    const j = index.get(`${c[1] + d[0]},${c[2] + d[1]}`);
    if (j !== undefined) onSelect(j);
  };
  const tMean = values ? mean(values.t) : 0, sMean = values ? mean(values.s) : 0;
  const describe = (t: number, s: number) => `Nhiệt độ ${t >= tMean ? 'cao hơn' : 'thấp hơn'}, độ mặn ${s >= sMean ? 'cao hơn' : 'thấp hơn'} trung bình vùng.`;
  return (
    <aside className="map-side" aria-label="Chi tiết" tabIndex={0} onKeyDown={move}>
      <div className="row-between" style={{ marginBottom: 8 }}>
        <Tabs compact label="Nội dung chi tiết" value={tab} onChange={setTab} items={[{ id: 'cell', label: 'Ô lưới' }, { id: 'cluster', label: 'Cụm' }, { id: 'ts', label: 'Biểu đồ T-S' }]} />
        <Button variant="ghost" compact iconOnly icon="close" onClick={onClose}>Đóng bảng chi tiết</Button>
      </div>
      {tab === 'cell' && (selected == null ? (
        <div className="stack text-small text-muted">
          <p>Bấm vào một ô trên bản đồ để xem tọa độ, nhiệt độ, độ mặn, dòng chảy và cụm.</p>
          <Button variant="secondary" compact onClick={() => onSelect(Math.floor(grid.cells.length / 2))}>Chọn ô giữa vùng</Button>
        </div>
      ) : cell.isPending ? <Loading /> : cell.isError ? <p className="field-error">{(cell.error as Error).message}</p> : (
        <>
          <h3>Ô hàng {cell.data!.row}, cột {cell.data!.col}</h3>
          <dl className="kv">
            <dt>Vĩ độ, kinh độ</dt><dd>{fmt(cell.data!.lat, 4)}°N, {fmt(cell.data!.lon, 4)}°E</dd>
            <dt>Nhiệt độ</dt><dd>{fmt(cell.data!.t)} °C</dd>
            <dt>Độ mặn</dt><dd>{fmt(cell.data!.s)} PSU</dd>
            <dt>Dòng chảy uo, vo</dt><dd>{fmt(cell.data!.u, 3)}, {fmt(cell.data!.v, 3)} m/s</dd>
            <dt>Tốc độ</dt><dd>{fmt(cell.data!.speed, 3)} m/s</dd>
            {MAIN_METHODS.map((m) => {
              const l = cell.data!.labels[m];
              return <Fragment key={m}><dt>{METHOD_LABEL[m]}</dt><dd>{l == null ? (HAS_CLUSTERS ? 'chưa công bố' : 'đợt sau') : l < 0 ? 'Nhiễu' : `Cụm ${l + 1}`}</dd></Fragment>;
            })}
          </dl>
          <p className="text-small text-muted" style={{ marginTop: 8 }}>Dùng phím mũi tên để chuyển sang ô bên cạnh.</p>
        </>
      ))}
      {tab === 'cluster' && (!clusters ? <p className="text-small text-muted">{HAS_CLUSTERS ? `Chưa có kết quả phân cụm được công bố cho ${METHOD_LABEL[method]} ở tháng này.` : 'Thông tin cụm (F6.5) có ở đợt sau, khi có kết quả DBSCAN được công bố.'}</p> : (
        <div className="stack">
          <p className="text-small text-muted">{METHOD_LABEL[method]} · {clusters.clusters.length} cụm · nhiễu {fmt((clusters.run.noise_ratio ?? 0) * 100, 1)}%</p>
          {clusters.clusters.map((c) => {
            const isSel = selected != null && clusters.labels[selected] === c.label;
            return (
              <section key={c.label} style={{ borderLeft: `4px solid ${clusterColor(c.label)}`, paddingLeft: 8, background: isSel ? 'var(--color-primary-subtle)' : undefined }}>
                <h4>Cụm {c.label + 1}{isSel ? ' (ô đang chọn)' : ''}</h4>
                <dl className="kv">
                  <dt>Số ô</dt><dd>{fmtInt(c.size)} ô · ~{fmtInt(c.area_km2)} km²</dd>
                  <dt>Nhiệt độ</dt><dd>{fmt(c.t_mean)} °C ({fmt(c.t_min)}-{fmt(c.t_max)})</dd>
                  <dt>Độ mặn</dt><dd>{fmt(c.s_mean)} PSU ({fmt(c.s_min)}-{fmt(c.s_max)})</dd>
                </dl>
                <p className="text-small text-muted">{describe(c.t_mean, c.s_mean)}</p>
              </section>
            );
          })}
        </div>
      ))}
      {tab === 'ts' && (!values || !clusters ? <p className="text-small text-muted">Cần kết quả phân cụm đã công bố để tô màu biểu đồ T-S.</p> : (
        <Suspense fallback={<Loading />}>
          <div style={{ height: 280 }}><TsChart values={values} labels={clusters.labels} selected={selected} onSelect={onSelect} /></div>
          <p className="text-small text-muted">Mỗi điểm là một ô, tô màu theo cụm. Bấm điểm để làm nổi ô trên bản đồ.</p>
        </Suspense>
      ))}
    </aside>
  );
}
