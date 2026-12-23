import type L from 'leaflet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Empty, ErrorState, Loading } from '../../components/States';
import { clusterColor, colorFor, SCALES } from '../../features/map/colors';
import { GridMap } from '../../features/map/GridMap';
import { useGrid, useMonths, usePublishedClusters, useRegions, useValues } from '../../features/map/useMapData';
import type { ApiError, Grid, Method } from '../../services/types';
import { fmt, fmtMonth, fmtPct, MAIN_METHODS, METHOD_LABEL } from '../../utils/format';

type Side = { method: Method; month: string };

function Pane({ grid, regionId, months, side, onChange, onReady, label }: { grid: Grid; regionId: number; months: string[]; side: Side; onChange: (s: Side) => void; onReady: (m: L.Map) => void; label: string }) {
  const clusters = usePublishedClusters(regionId, side.month, side.method);
  const values = useValues(regionId, side.month);
  const colors = useMemo(() => (clusters.data && !clusters.isError ? clusters.data.labels.map(clusterColor)
    : values.data ? values.data.t.map((v) => colorFor(v, grid.domain.t, SCALES.t)) : null), [clusters.data, clusters.isError, values.data, grid]);
  const run = clusters.isError ? undefined : clusters.data?.run;
  return (
    <section className="split-pane" aria-label={label}>
      <div className="split-head">
        <b>{label}</b>
        <label className="sr-only" htmlFor={`${label}-m`}>Phương pháp</label>
        <select id={`${label}-m`} className="select" value={side.method} onChange={(e) => onChange({ ...side, method: e.target.value as Method })}>
          {MAIN_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
        </select>
        <label className="sr-only" htmlFor={`${label}-t`}>Tháng</label>
        <select id={`${label}-t`} className="select" value={side.month} onChange={(e) => onChange({ ...side, month: e.target.value })}>
          {months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
        </select>
      </div>
      <div className="map-box" style={{ flex: 1 }}>
        <GridMap grid={grid} colors={colors} zones onReady={onReady} label={`${label}: ${METHOD_LABEL[side.method]} ${fmtMonth(side.month)}`} />
        {clusters.isError && <div className="map-state"><div style={{ padding: 12 }}>{(clusters.error as ApiError).status === 501
          ? <Empty title="Chưa có ở Đợt 1" text="So sánh hai bản đồ cụm (F6.7) cần kết quả DBSCAN được công bố, làm ở đợt sau. Đang hiển thị lớp nhiệt độ." />
          : <Empty title="Chưa công bố" text={`${METHOD_LABEL[side.method]} chưa có bản công bố ${fmtMonth(side.month)}. Đang hiển thị lớp nhiệt độ.`} />}</div></div>}
      </div>
      <div className="split-foot" aria-live="polite">
        {run ? <>
          <span>Số cụm: <b className="num">{run.n_clusters}</b></span>
          <span>Silhouette: <b className="num">{fmt(run.silhouette, 3)}</b></span>
          <span>Davies-Bouldin: <b className="num">{fmt(run.davies_bouldin, 3)}</b></span>
          <span>Nhiễu: <b className="num">{fmtPct(run.noise_ratio)}</b></span>
          <span>Mảnh không gian: <b className="num">{fmt(run.spatial_fragments, 2)}</b></span>
          <span>Lệch trong cụm: <b className="num">{fmt(run.within_cluster_sd, 2)}</b></span>
          <span>Cụm lớn nhất: <b className="num">{fmtPct(run.largest_cluster_ratio)}</b></span>
        </> : clusters.isPending ? <span>Đang tải chỉ số...</span> : <span className="text-muted">Không có chỉ số.</span>}
      </div>
    </section>
  );
}

/** S02 - F6.7 hai bản đồ cạnh nhau, đồng bộ thu phóng và di chuyển. */
export default function CompareMapsPage() {
  const regions = useRegions();
  const [picked, setPicked] = useState<number | null>(null);
  const regionId = picked ?? regions.data?.[0]?.id ?? null;
  const grid = useGrid(regionId);
  const months = useMonths(regionId);
  const latest = months.data?.published.network?.slice(-1)[0] ?? '2024-11';
  const [left, setLeft] = useState<Side | null>(null);
  const [right, setRight] = useState<Side | null>(null);
  useEffect(() => { document.title = 'Hai bản đồ song song - Phân cụm vùng biển'; }, []);
  useEffect(() => { if (months.data && !left) { setLeft({ method: 'baseline', month: latest }); setRight({ method: 'network', month: latest }); } }, [months.data, latest, left]);
  const maps = useRef<L.Map[]>([]);
  const syncing = useRef(false);
  const onReady = useCallback((idx: number) => (m: L.Map) => {
    maps.current[idx] = m;
    m.on('move', () => {
      if (syncing.current) return;
      const other = maps.current[1 - idx];
      if (!other) return;
      syncing.current = true;
      other.setView(m.getCenter(), m.getZoom(), { animate: false });
      syncing.current = false;
    });
  }, []);
  const readyL = useMemo(() => onReady(0), [onReady]);
  const readyR = useMemo(() => onReady(1), [onReady]);

  if (regions.data && !regions.data.length) return <div className="page"><Empty title="Chưa có vùng nào được công bố" /></div>;
  if (regions.isPending || grid.isPending || months.isPending) return <Loading label="Đang tải bản đồ..." />;
  if (regions.isError || grid.isError || months.isError) return <ErrorState error={regions.error ?? grid.error ?? months.error} onRetry={() => { regions.refetch(); grid.refetch(); months.refetch(); }} />;
  if (!left || !right || !regionId) return <Empty title="Chưa có vùng nào được công bố" />;
  return (
    <>
      <div className="split-toolbar">
        <h1 style={{ fontSize: 20, lineHeight: '26px', fontWeight: 700 }}>Hai bản đồ song song</h1>
        <label className="sr-only" htmlFor="cmp-region">Vùng biển</label>
        <select id="cmp-region" className="select" style={{ width: 'auto', minWidth: 160 }} value={regionId} onChange={(e) => { setPicked(Number(e.target.value)); setLeft(null); setRight(null); }}>
          {regions.data!.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <span className="text-muted text-small">Thu phóng, kéo một bản đồ thì bản đồ kia đi theo. Ví dụ: DBSCAN nền bên trái, cải tiến bên phải.</span>
      </div>
      <div className="split">
        <Pane grid={grid.data} regionId={regionId} months={months.data.months} side={left} onChange={setLeft} onReady={readyL} label="Bên trái" />
        <Pane grid={grid.data} regionId={regionId} months={months.data.months} side={right} onChange={setRight} onReady={readyR} label="Bên phải" />
      </div>
    </>
  );
}
