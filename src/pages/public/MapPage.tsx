import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/Field';
import { Empty, ErrorState, Loading } from '../../components/States';
import { clusterColor, colorFor, SCALES, VAR_LABEL, VAR_UNIT, type Variable } from '../../features/map/colors';
import { DetailPanel } from '../../features/map/DetailPanel';
import { GridMap } from '../../features/map/GridMap';
import { ClusterLegend, ScaleLegend } from '../../features/map/Legend';
import { TimeBar } from '../../features/map/TimeBar';
import { useGrid, useMonths, usePublishedClusters, useRegions, useValues } from '../../features/map/useMapData';
import { isAvailable } from '../../services/client';
import type { Method } from '../../services/types';
import { fmt, fmtMonth, MAIN_METHODS, METHOD_LABEL } from '../../utils/format';
import { inSeason, type Season } from '../../utils/seasons';

type Layer = Variable | 'clusters';
/** Lớp cụm (F6.3) đọc bản công bố (F4.8); khi chưa có API (chế độ cũ) chỉ có nhiệt độ, độ mặn (F6.2). */
const HAS_CLUSTERS = isAvailable('GET', '/public/regions/0/clusters');
const LAYERS: { id: Layer; label: string }[] = [
  { id: 't', label: 'Nhiệt độ' },
  { id: 's', label: 'Độ mặn' },
  { id: 'clusters', label: 'Cụm' },
];

/** S01 - Bản đồ công khai: F6.1-F6.6, F6.8, F6.9, N1. */
export default function MapPage() {
  const [sp, setSp] = useSearchParams();
  const regions = useRegions();
  const regionId = Number(sp.get('region')) || regions.data?.[0]?.id || null;
  const grid = useGrid(regionId);
  const months = useMonths(regionId);
  const wanted = (sp.get('layer') as Layer) || (HAS_CLUSTERS ? 'clusters' : 't');
  const layer: Layer = wanted === 'clusters' && !HAS_CLUSTERS ? 't' : wanted;
  const method = (sp.get('method') as Method) || 'network';
  const [season, setSeason] = useState<Season>('all');
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 768);
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth >= 992);
  const [currents, setCurrents] = useState(false);

  const monthList = useMemo(() => (months.data?.months ?? []).filter((m) => inSeason(m, season)), [months.data, season]);
  const published = months.data?.published[method] ?? [];
  const defaultMonth = published.length ? published[published.length - 1] : monthList[monthList.length - 1];
  const month = sp.get('month') && monthList.includes(sp.get('month')!) ? sp.get('month')! : (monthList.includes(defaultMonth ?? '') ? defaultMonth : monthList[monthList.length - 1]) ?? null;

  const values = useValues(regionId, month);
  const clusters = usePublishedClusters(regionId, month, method, HAS_CLUSTERS);
  const set = (k: string, v: string) => setSp((p) => { const n = new URLSearchParams(p); n.set(k, v); return n; }, { replace: true });
  useEffect(() => { document.title = 'Bản đồ - Phân cụm vùng biển'; }, []);

  const colors = useMemo(() => {
    if (!grid.data) return null;
    if (layer === 'clusters') return clusters.data && !clusters.isError ? clusters.data.labels.map(clusterColor) : null;
    if (!values.data) return null;
    return values.data[layer].map((v) => colorFor(v, grid.data!.domain[layer], SCALES[layer]));
  }, [grid.data, layer, values.data, clusters.data, clusters.isError]);

  if (regions.isPending) return <div className="map-page"><div className="map-state"><div><Loading label="Đang tải danh sách vùng..." /></div></div></div>;
  if (regions.isError) return <div className="map-page"><div className="map-state"><div><ErrorState error={regions.error} onRetry={() => regions.refetch()} /></div></div></div>;
  if (!regions.data.length) return <div className="map-page"><div className="map-state"><div>{HAS_CLUSTERS ? <Empty title="Chưa có vùng nào được công bố" text="Khi quản trị viên công bố kết quả phân cụm, bản đồ sẽ hiển thị tại đây." />
        : <Empty title="Chưa có vùng nào có dữ liệu" text="Khi quản trị viên nhập dữ liệu và kích hoạt một phiên bản, bản đồ nhiệt độ, độ mặn sẽ hiển thị tại đây." />}</div></div></div>;

  const title = layer === 'clusters' ? `Cụm · ${METHOD_LABEL[method]}` : `${VAR_LABEL[layer]} (${VAR_UNIT[layer]})`;
  const region = regions.data.find((r) => r.id === regionId);
  const tooltip = (i: number) => {
    const v = values.data;
    if (!v) return '';
    const l = clusters.data?.labels[i];
    return `${fmt(v.t[i])} °C · ${fmt(v.s[i])} PSU${layer === 'clusters' && l != null ? ` · ${l < 0 ? 'Nhiễu' : `Cụm ${l + 1}`}` : ''}`;
  };

  return (
    <div className="map-page">
      <h1 className="sr-only">Bản đồ phân cụm vùng biển {region?.name}</h1>
      {grid.isError ? <div className="map-state"><div><ErrorState error={grid.error} onRetry={() => grid.refetch()} /></div></div> :
        grid.data ? <GridMap grid={grid.data} colors={colors} zones={layer === 'clusters'} selected={selected} onSelect={(i) => { setSelected(i); setSideOpen(true); }} tooltip={tooltip} currents={currents ? values.data : null} label={`Bản đồ ${title}, ${month ? fmtMonth(month) : ''}`} />
          : <div className="map-state"><div><Loading label="Đang tải lưới ô..." /></div></div>}

      {grid.data && month && (
        <div className="map-title" aria-live="polite">
          <div className="main">{title}</div>
          <div className="sub">{region?.name} · {fmtMonth(month)}</div>
          {layer === 'clusters' ? (clusters.data && !clusters.isError ? <ClusterLegend labels={[...new Set(clusters.data.labels)].sort((a, b) => a - b)} /> : null)
            : <ScaleLegend variable={layer} domain={grid.data.domain[layer]} />}
        </div>
      )}

      {layer === 'clusters' && clusters.isError && grid.data && (
        <div className="map-state"><div style={{ padding: 16 }}>
          <Empty title="Chưa có kết quả được công bố" text={`${METHOD_LABEL[method]} chưa có bản công bố cho ${month ? fmtMonth(month) : 'tháng này'}. Chọn tháng khác hoặc xem lớp nhiệt độ, độ mặn.`}
            action={<div className="row" style={{ justifyContent: 'center' }}>
              {published.length > 0 && <Button variant="secondary" onClick={() => set('month', published[published.length - 1])}>Đến tháng có kết quả mới nhất</Button>}
              <Button variant="ghost" onClick={() => set('layer', 't')}>Xem nhiệt độ</Button>
            </div>} />
        </div></div>
      )}
      {(layer !== 'clusters' ? values.isFetching : clusters.isFetching) && <div className="map-state" aria-hidden="true"><div style={{ background: 'transparent', boxShadow: 'none' }}><span className="spinner" /></div></div>}

      <section className={`map-panel${panelOpen ? '' : ' is-collapsed'}`} aria-label="Điều khiển bản đồ" aria-hidden={!panelOpen} inert={!panelOpen}>
        <SelectField label="Vùng biển" value={regionId ?? ''} onChange={(e) => { set('region', e.target.value); setSelected(null); }}
          hint={regions.data.length === 1 ? (HAS_CLUSTERS ? 'Hiện có 1 vùng đã công bố kết quả.' : 'Hiện có 1 vùng có dữ liệu.') : undefined}>
          {regions.data.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </SelectField>
        <fieldset className="fieldset" style={{ marginTop: 8 }}>
          <legend>Lớp hiển thị</legend>
          <div className="layer-list">
            {LAYERS.map((l) => (
              <button key={l.id} type="button" className="layer-item" aria-pressed={layer === l.id} disabled={l.id === 'clusters' && !HAS_CLUSTERS} title={l.id === 'clusters' && !HAS_CLUSTERS ? 'Kết quả phân cụm được công bố ở đợt sau' : undefined} onClick={() => set('layer', l.id)}>{l.label}{l.id === 'clusters' && !HAS_CLUSTERS && <span className="nav-later">Đợt sau</span>}<span className="dot" /></button>
            ))}
            <button type="button" className="layer-item" aria-pressed={currents} onClick={() => setCurrents((c) => !c)}>Vector dòng chảy<span className="dot" /></button>
          </div>
        </fieldset>
        {layer === 'clusters' && (
          <SelectField label="Phương pháp" value={method} onChange={(e) => set('method', e.target.value)}>
            {MAIN_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
          </SelectField>
        )}
        <hr className="panel-sep" />
        <div className="layer-list">
          <button type="button" className="layer-item" aria-pressed={sideOpen} onClick={() => setSideOpen((s) => !s)}>Chi tiết ô, cụm, biểu đồ T-S<span className="dot" /></button>
        </div>
        <p className="text-small text-muted" style={{ marginTop: 8 }}>Dữ liệu: Copernicus GLORYS12V1, trung bình tháng, tầng mặt. Kết quả là thông tin tham khảo.</p>
      </section>
      <button type="button" className={`map-panel-handle${panelOpen ? '' : ' is-collapsed'}`} aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)}
        aria-label={panelOpen ? 'Thu gọn bảng điều khiển' : 'Mở bảng điều khiển'}>{panelOpen ? '‹' : '›'}</button>

      {sideOpen && grid.data && month && regionId && (
        <DetailPanel grid={grid.data} regionId={regionId} month={month} values={values.data} clusters={clusters.isError ? undefined : clusters.data} method={method}
          selected={selected} onSelect={setSelected} onClose={() => setSideOpen(false)} />
      )}

      {months.isError ? null : month && (
        <TimeBar months={monthList} month={month} onMonth={(m) => set('month', m)} playing={playing} onPlaying={setPlaying} season={season}
          onSeason={(s) => { setSeason(s); setPlaying(false); }} />
      )}
    </div>
  );
}
