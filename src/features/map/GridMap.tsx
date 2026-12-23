import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, useMap, ZoomControl } from 'react-leaflet';
import { SHOW_VN_LABELS, TILE_ATTRIBUTION, TILE_OPTIONS, TILE_URL } from './tiles';
import { addVnLabels } from './vn-labels';
import type { Grid, MonthValues } from '../../services/types';

export interface GridMapProps {
  grid: Grid;
  colors: (string | null)[] | null;
  selected?: number | null;
  onSelect?: (index: number) => void;
  tooltip?: (index: number) => string;
  currents?: MonthValues | null;
  edges?: [number, number][] | null;
  onReady?: (map: L.Map) => void;
  label: string;
}

/** Độ đục của lớp ô: để đường bờ, địa danh trên nền hiện xuyên qua (ô 1/12° sát bờ lấn lên đất tới nửa ô). */
const CELL_OPACITY = 0.75;

function CellsLayer({ grid, colors, selected, onSelect, tooltip }: Pick<GridMapProps, 'grid' | 'colors' | 'selected' | 'onSelect' | 'tooltip'>) {
  const map = useMap();
  const rects = useRef<L.Rectangle[]>([]);
  const highlight = useRef<L.Rectangle | null>(null);
  const cb = useRef({ onSelect, tooltip });
  cb.current = { onSelect, tooltip };

  useEffect(() => {
    // Ô vẽ đặc trên canvas riêng, độ trong suốt đặt cho cả pane: chỗ hai ô phủ chồng không bị đậm thành vệt.
    // z-index 390: trên nền (200), dưới overlayPane (400) nơi có viền ô chọn, dòng chảy, cạnh mạng lưới.
    const pane = map.getPane('cells') ?? map.createPane('cells');
    pane.style.zIndex = '390';
    pane.style.opacity = String(CELL_OPACITY);
    const renderer = L.canvas({ padding: 0.3, pane: 'cells' });
    const group = L.layerGroup().addTo(map);
    // Phủ dư 2% để không lộ khe trắng do tọa độ trong dữ liệu đã làm tròn 4 chữ số
    const h = (grid.step / 2) * 1.02;
    rects.current = grid.cells.map((c, i) => {
      const r = L.rectangle([[c[3] - h, c[4] - h], [c[3] + h, c[4] + h]], { renderer, weight: 0, fillOpacity: 0, fillColor: '#000', interactive: true });
      r.on('click', () => cb.current.onSelect?.(i));
      r.on('mouseover', () => { if (cb.current.tooltip) r.bindTooltip(cb.current.tooltip(i), { sticky: true, className: 'cell-tooltip' }).openTooltip(); });
      r.addTo(group);
      return r;
    });
    const lats = grid.cells.map((c) => c[3]), lons = grid.cells.map((c) => c[4]);
    map.fitBounds([[Math.min(...lats) - h, Math.min(...lons) - h], [Math.max(...lats) + h, Math.max(...lons) + h]], { padding: [24, 24], animate: false });
    // Gỡ cả renderer: không gỡ thì canvas rỗng cũ dồn lại trong pane mỗi lần dựng lại lớp ô.
    // Gỡ chậm 1 khung: Leaflet 1.9.4 vẽ lại ngay khi fitBounds nhưng không hủy khung vẽ đã hẹn lúc thêm ô,
    // gỡ ngay thì khung đó chạy sau khi canvas bị xóa → lỗi "reading 'clearRect'". Khung hẹn trước chạy trước khung này.
    return () => {
      group.remove();
      rects.current = [];
      requestAnimationFrame(() => { if (map.hasLayer(renderer)) map.removeLayer(renderer); });
    };
  }, [grid, map]);

  useEffect(() => {
    rects.current.forEach((r, i) => {
      const c = colors?.[i];
      r.setStyle({ fillColor: c ?? '#000', fillOpacity: c ? 1 : 0 });
    });
  }, [colors]);

  useEffect(() => {
    highlight.current?.remove();
    if (selected == null) return;
    const c = grid.cells[selected];
    const h = grid.step / 2;
    highlight.current = L.rectangle([[c[3] - h, c[4] - h], [c[3] + h, c[4] + h]], { color: '#FFC800', weight: 3, fill: false, interactive: false }).addTo(map);
    return () => { highlight.current?.remove(); };
  }, [selected, grid, map]);
  return null;
}

function CurrentsLayer({ grid, currents }: { grid: Grid; currents: MonthValues }) {
  const map = useMap();
  useEffect(() => {
    const renderer = L.canvas({ padding: 0.3 });
    const group = L.layerGroup().addTo(map);
    const draw = () => {
      group.clearLayers();
      const every = map.getZoom() >= 9 ? 1 : map.getZoom() >= 8 ? 2 : 3;
      grid.cells.forEach((c, i) => {
        if (c[1] % every || c[2] % every) return;
        const u = currents.u[i], v = currents.v[i];
        const speed = Math.hypot(u, v);
        if (speed < 0.01) return;
        const len = grid.step * every * 0.9 * Math.min(1, speed / 0.6);
        const ang = Math.atan2(v, u);
        const end: [number, number] = [c[3] + Math.sin(ang) * len, c[4] + Math.cos(ang) * len];
        const head = len * 0.35;
        const left: [number, number] = [end[0] - Math.sin(ang - 0.5) * head, end[1] - Math.cos(ang - 0.5) * head];
        const right: [number, number] = [end[0] - Math.sin(ang + 0.5) * head, end[1] - Math.cos(ang + 0.5) * head];
        L.polyline([[c[3], c[4]], end], { renderer, color: '#FFFFFF', weight: 1.4, opacity: 0.9, interactive: false }).addTo(group);
        L.polyline([left, end, right], { renderer, color: '#FFFFFF', weight: 1.4, opacity: 0.9, interactive: false }).addTo(group);
      });
    };
    draw();
    map.on('zoomend', draw);
    // Gỡ cả renderer: Leaflet giữ canvas của renderer trên bản đồ sau khi gỡ hết lớp, bật tắt nhiều lần sẽ dồn canvas rỗng.
    return () => { map.off('zoomend', draw); group.remove(); if (map.hasLayer(renderer)) map.removeLayer(renderer); };
  }, [grid, currents, map]);
  return null;
}

function EdgesLayer({ grid, edges }: { grid: Grid; edges: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    const renderer = L.canvas({ padding: 0.3 });
    const lines = edges.map(([a, b]) => [[grid.cells[a][3], grid.cells[a][4]], [grid.cells[b][3], grid.cells[b][4]]] as [number, number][]);
    const layer = L.polyline(lines, { renderer, color: '#AFFAFF', weight: 1, opacity: 0.75, interactive: false }).addTo(map);
    return () => { layer.remove(); };
  }, [grid, edges, map]);
  return null;
}

function VnLabels() {
  const map = useMap();
  useEffect(() => addVnLabels(map), [map]);
  return null;
}

function Ready({ onReady }: { onReady?: (m: L.Map) => void }) {
  const map = useMap();
  useEffect(() => { onReady?.(map); }, [map, onReady]);
  return null;
}

export function GridMap({ grid, colors, selected, onSelect, tooltip, currents, edges, onReady, label }: GridMapProps) {
  const center = useMemo<[number, number]>(() => {
    const lats = grid.cells.map((c) => c[3]), lons = grid.cells.map((c) => c[4]);
    return [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lons) + Math.max(...lons)) / 2];
  }, [grid]);
  return (
    <MapContainer center={center} zoom={8} zoomControl={false} preferCanvas attributionControl aria-label={label} style={{ height: '100%', width: '100%' }}>
      <ZoomControl position="bottomright" zoomInTitle="Phóng to" zoomOutTitle="Thu nhỏ" />
      {TILE_URL && <TileLayer url={TILE_URL} attribution={`${TILE_ATTRIBUTION} · E.U. Copernicus Marine Service`} {...TILE_OPTIONS} />}
      {SHOW_VN_LABELS && <VnLabels />}
      <CellsLayer grid={grid} colors={colors} selected={selected} onSelect={onSelect} tooltip={tooltip} />
      {edges && <EdgesLayer grid={grid} edges={edges} />}
      {currents && <CurrentsLayer grid={grid} currents={currents} />}
      <Ready onReady={onReady} />
    </MapContainer>
  );
}
