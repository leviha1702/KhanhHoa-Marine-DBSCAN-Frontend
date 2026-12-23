import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapContainer, TileLayer, useMap, ZoomControl } from 'react-leaflet';
import { SHOW_VN_LABELS, TILE_ATTRIBUTION, TILE_OPTIONS, TILE_URL } from './tiles';
import { addVnLabels } from './vn-labels';
import { addBorders, type BorderStyle } from './borders';
import { useMapTheme, type MapTheme, type MapThemeMode } from './useDayNight';
import { zoneBorders } from './zones';
import './map-theme.css';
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
  /** Màu là cụm (phân loại): vẽ đường ranh giới giữa các cụm để đọc thành từng vùng. Không dùng cho thang màu liên tục. */
  zones?: boolean;
}

/**
 * Pane trang trí không nhận chuột: lớp ở trên lớp ô (khung ô đang chọn, viền cụm, dòng chảy, cạnh mạng lưới) mà nằm ở
 * overlayPane thì canvas/svg của nó phủ kín bản đồ và nuốt cú nhấp, nên sau lần chọn ô đầu tiên không chọn được ô khác
 * (người dùng báo 23/12). Đặt riêng từng pane với pointer-events: none để cú nhấp luôn xuống lớp ô (pane 'cells', 390).
 */
function decorPane(map: L.Map, name: string, z: number): string {
  if (!map.getPane(name)) {
    const pane = map.createPane(name);
    pane.style.zIndex = String(z);
    pane.style.pointerEvents = 'none';
  }
  return name;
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
    // N14: độ đục theo chế độ sáng/tối đặt trong map-theme.css (biến --cell-opacity), mặc định CELL_OPACITY.
    pane.style.opacity = `var(--cell-opacity, ${CELL_OPACITY})`;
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
    const pane = decorPane(map, 'cell-highlight', 398);
    const renderer = L.svg({ pane, padding: 0.3 });
    highlight.current = L.rectangle([[c[3] - h, c[4] - h], [c[3] + h, c[4] + h]], { renderer, pane, color: '#FFC800', weight: 3, fill: false, interactive: false }).addTo(map);
    return () => { highlight.current?.remove(); if (map.hasLayer(renderer)) map.removeLayer(renderer); };
  }, [selected, grid, map]);
  return null;
}

function CurrentsLayer({ grid, currents }: { grid: Grid; currents: MonthValues }) {
  const map = useMap();
  useEffect(() => {
    const pane = decorPane(map, 'map-decor', 396);
    const renderer = L.canvas({ padding: 0.3, pane });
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
        L.polyline([[c[3], c[4]], end], { renderer, pane, color: '#FFFFFF', weight: 1.4, opacity: 0.9, interactive: false }).addTo(group);
        L.polyline([left, end, right], { renderer, pane, color: '#FFFFFF', weight: 1.4, opacity: 0.9, interactive: false }).addTo(group);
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
    const pane = decorPane(map, 'map-decor', 396);
    const renderer = L.canvas({ padding: 0.3, pane });
    const lines = edges.map(([a, b]) => [[grid.cells[a][3], grid.cells[a][4]], [grid.cells[b][3], grid.cells[b][4]]] as [number, number][]);
    const layer = L.polyline(lines, { renderer, pane, color: '#AFFAFF', weight: 1, opacity: 0.75, interactive: false }).addTo(map);
    return () => { layer.remove(); };
  }, [grid, edges, map]);
  return null;
}

/**
 * N14: đường ranh giới cụm, màu theo chế độ sáng/tối. Vẽ bằng SVG (một path cho mọi cạnh): nét sắc ở mọi mức phóng,
 * không thêm canvas vào bản đồ (lớp ô và lớp dòng chảy dùng canvas), gỡ ngay được (không có lỗi clearRect như canvas).
 */
function ZonesLayer({ grid, colors, theme }: { grid: Grid; colors: (string | null)[]; theme: MapTheme }) {
  const map = useMap();
  useEffect(() => {
    const pane = decorPane(map, 'zones', 392);
    const renderer = L.svg({ pane, padding: 0.3 });
    const color = theme === 'night' ? '#E6EEF7' : '#FFFFFF';
    const layer = L.polyline(zoneBorders(grid.cells, colors, grid.step), { renderer, pane, color, weight: 1.2, opacity: theme === 'night' ? 0.55 : 0.85, interactive: false, className: 'zone-borders' }).addTo(map);
    return () => { layer.remove(); if (map.hasLayer(renderer)) map.removeLayer(renderer); };
  }, [grid, colors, theme, map]);
  return null;
}

/** N14: gắn class chế độ lên khung Leaflet (không qua className của MapContainer: React ghi đè class Leaflet đặt). */
function ThemeClass({ theme }: { theme: MapTheme }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    el.classList.toggle('map-night', theme === 'night');
    el.classList.toggle('map-day', theme === 'day');
  }, [theme, map]);
  return null;
}

const THEME_MODES: { id: MapThemeMode; label: string; title: string }[] = [
  { id: 'auto', label: 'Tự động', title: 'Sáng từ 06:00 đến 18:00, tối ngoài giờ đó (theo giờ trên máy)' },
  { id: 'day', label: 'Sáng', title: 'Luôn dùng bản đồ sáng' },
  { id: 'night', label: 'Tối', title: 'Luôn dùng bản đồ tối' },
];

/** N14: nút chọn chế độ bản đồ, control Leaflet góc dưới trái (góc phải bị bảng chi tiết của trang Bản đồ che). */
function ThemeControl({ mode, setMode }: { mode: MapThemeMode; setMode: (m: MapThemeMode) => void }) {
  const map = useMap();
  const [box, setBox] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const Ctl = L.Control.extend({
      onAdd: () => {
        const el = L.DomUtil.create('div', 'leaflet-control map-theme-control');
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
        return el;
      },
    });
    const ctl = new Ctl({ position: 'bottomleft' }).addTo(map);
    setBox(ctl.getContainer() ?? null);
    return () => { ctl.remove(); setBox(null); };
  }, [map]);
  if (!box) return null;
  return createPortal(
    <div role="group" aria-label="Chế độ màu bản đồ">
      {THEME_MODES.map((m) => (
        <button key={m.id} type="button" aria-pressed={mode === m.id} title={m.title} onClick={() => setMode(m.id)}>{m.label}</button>
      ))}
    </div>,
    box,
  );
}

const BORDER_STYLE: Record<MapTheme, BorderStyle> = {
  day: { line: '#FFF7D6', halo: '#1F2933' },
  night: { line: '#D7E3F0', halo: '#05101C' },
};

/** N14: biên giới quốc gia trên đất liền (borders.ts). Dựng một lần, đổi màu khi đổi chế độ. */
function BordersLayer({ theme }: { theme: MapTheme }) {
  const map = useMap();
  const ref = useRef<ReturnType<typeof addBorders> | null>(null);
  const first = useRef(theme);
  useEffect(() => {
    ref.current = addBorders(map, BORDER_STYLE[first.current]);
    return () => { ref.current?.remove(); ref.current = null; };
  }, [map]);
  useEffect(() => { ref.current?.restyle(BORDER_STYLE[theme]); }, [theme]);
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

export function GridMap({ grid, colors, selected, onSelect, tooltip, currents, edges, onReady, label, zones }: GridMapProps) {
  const { mode, theme, setMode } = useMapTheme();
  const center = useMemo<[number, number]>(() => {
    const lats = grid.cells.map((c) => c[3]), lons = grid.cells.map((c) => c[4]);
    return [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lons) + Math.max(...lons)) / 2];
  }, [grid]);
  return (
    <MapContainer center={center} zoom={8} zoomControl={false} preferCanvas attributionControl aria-label={label} style={{ height: '100%', width: '100%' }}>
      <ZoomControl position="bottomright" zoomInTitle="Phóng to" zoomOutTitle="Thu nhỏ" />
      {TILE_URL && <TileLayer url={TILE_URL} attribution={`${TILE_ATTRIBUTION} · E.U. Copernicus Marine Service`} {...TILE_OPTIONS} />}
      {SHOW_VN_LABELS && <BordersLayer theme={theme} />}
      {SHOW_VN_LABELS && <VnLabels />}
      <ThemeClass theme={theme} />
      <ThemeControl mode={mode} setMode={setMode} />
      <CellsLayer grid={grid} colors={colors} selected={selected} onSelect={onSelect} tooltip={tooltip} />
      {zones && colors && <ZonesLayer grid={grid} colors={colors} theme={theme} />}
      {edges && <EdgesLayer grid={grid} edges={edges} />}
      {currents && <CurrentsLayer grid={grid} currents={currents} />}
      <Ready onReady={onReady} />
    </MapContainer>
  );
}
