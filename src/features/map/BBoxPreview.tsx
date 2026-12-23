import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { fmt, fmtInt } from '../../utils/format';
import { loadLand, MIN_SEA_SHARE, seaShare, type LandMask } from './land';
import { SHOW_VN_LABELS, TILE_ATTRIBUTION, TILE_OPTIONS, TILE_URL } from './tiles';
import { addVnLabels } from './vn-labels';

export type BBox = { latMin: number; latMax: number; lonMin: number; lonMax: number };

/** Lưới GLORYS12V1 1/12°: khung chọn trên bản đồ được nới ra tới mép ô lưới gần nhất để không cắt đôi ô. */
const STEP = 1 / 12;
const BIG_CELLS = 10000;
const BLUE = '#0E7490';
const RED = '#B91C1C';
const pct = (x: number) => `${Math.round(x * 100)}%`;
const snapDown = (x: number) => Number((Math.floor(x / STEP + 1e-3) * STEP).toFixed(4));
const snapUp = (x: number) => Number((Math.ceil(x / STEP - 1e-3) * STEP).toFixed(4));
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const valid = (b: BBox) => [b.latMin, b.latMax, b.lonMin, b.lonMax].every(Number.isFinite) && b.latMin < b.latMax && b.lonMin < b.lonMax;
const fromBounds = (b: L.LatLngBounds): BBox => ({ latMin: b.getSouth(), latMax: b.getNorth(), lonMin: b.getWest(), lonMax: b.getEast() });
const snap = (b: L.LatLngBounds): BBox => ({
  latMin: snapDown(clamp(b.getSouth(), -80, 90)), latMax: snapUp(clamp(b.getNorth(), -80, 90)),
  lonMin: snapDown(clamp(b.getWest(), -180, 180)), lonMax: snapUp(clamp(b.getEast(), -180, 180)),
});
const toBounds = (b: BBox) => L.latLngBounds([b.latMin, b.lonMin], [b.latMax, b.lonMax]);
/** Góc SW, NW, NE, SE; góc đối diện của góc i là (i + 2) % 4. */
const corners = (b: BBox): L.LatLngTuple[] => [[b.latMin, b.lonMin], [b.latMax, b.lonMin], [b.latMax, b.lonMax], [b.latMin, b.lonMax]];
const handleIcon = (i: number) => L.divIcon({
  className: 'bbox-handle', iconSize: [14, 14],
  html: `<span style="display:block;width:14px;height:14px;box-sizing:border-box;background:#fff;border:2px solid #0E7490;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.35);cursor:${i % 2 ? 'nwse-resize' : 'nesw-resize'}"></span>`,
});

/** Cỡ khung: số ô lưới 1/12° (tính cả ô đất liền), kích thước gần đúng theo km và tỷ lệ biển (sea: undefined = đang tải mặt nạ đất liền). */
function Size({ b, approx, sea }: { b: BBox; approx: boolean; sea: number | null | undefined }) {
  const rows = Math.round((b.latMax - b.latMin) * 12);
  const cols = Math.round((b.lonMax - b.lonMin) * 12);
  const km = (deg: number) => Math.round(deg * 111.32);
  const w = km((b.lonMax - b.lonMin) * Math.cos((((b.latMin + b.latMax) / 2) * Math.PI) / 180));
  const big = rows * cols > BIG_CELLS;
  const land = sea != null && sea < MIN_SEA_SHARE;
  return (
    <p className="text-small" style={{ margin: 0, color: land ? RED : big ? '#B45309' : undefined }} aria-live="polite">
      <span className="text-muted">{approx ? 'Đang chọn: ' : 'Khung: '}</span>
      {fmt(b.latMin, 2)}-{fmt(b.latMax, 2)}°N · {fmt(b.lonMin, 2)}-{fmt(b.lonMax, 2)}°E · {approx ? '≈ ' : ''}{rows} × {cols} = {fmtInt(rows * cols)} ô lưới · ≈ {fmtInt(km(b.latMax - b.latMin))} × {fmtInt(w)} km
      {sea != null && <> · <b>biển ≈ {pct(sea)}</b>{land && ` (cần từ ${pct(MIN_SEA_SHARE)})`}</>}
      {sea === null && ' · chưa có dữ liệu bờ biển cho khu vực này, không kiểm được tỷ lệ biển'}
      {big && ' · vùng lớn: tải dữ liệu và phân cụm sẽ lâu'}
    </p>
  );
}

/** F2.1 vẽ khung vùng lên bản đồ để quản trị viên xác nhận trước khi lưu; có onPick thì kéo chuột vẽ khung, kéo 4 góc để chỉnh, thay cho gõ tọa độ. */
export default function BBoxPreview({ latMin, latMax, lonMin, lonMax, onPick, onSeaShare }: BBox & { onPick?: (b: BBox) => void; onSeaShare?: (share: number | null) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const rect = useRef<L.Rectangle | null>(null);
  const handles = useRef<L.Marker[]>([]);
  const cur = useRef<BBox>({ latMin, latMax, lonMin, lonMax });
  const fromMap = useRef(false);
  const pick = useRef(onPick);
  pick.current = onPick;
  const editable = Boolean(onPick);
  const [drawing, setDrawing] = useState(false);
  const [live, setLive] = useState<BBox | null>(null);
  const [liveSea, setLiveSea] = useState<number | null>(null);
  const [reject, setReject] = useState<string | null>(null);
  const [land, setLand] = useState<LandMask | null>(null);
  const landRef = useRef<LandMask | null>(null);
  landRef.current = land;
  const box: BBox = { latMin, latMax, lonMin, lonMax };
  cur.current = box;
  const sea = !land || !valid(box) ? undefined : seaShare(land, box);
  const share = (b: BBox, fast = false) => (landRef.current ? seaShare(landRef.current, b, fast ? 600 : 4000) : null);
  /** Đang kéo: cập nhật khung tạm, đổi đỏ khi chủ yếu là đất. */
  const preview = (layer: L.Rectangle | null, b: L.LatLngBounds) => {
    const fb = fromBounds(b);
    const s = share(fb, true);
    layer?.setStyle({ color: s != null && s < MIN_SEA_SHARE ? RED : layer === rect.current ? BLUE : '#B45309' });
    setLive(fb); setLiveSea(s);
  };

  /** Đặt khung và 4 góc đúng vị trí (không đổi mức phóng). */
  const place = (b: BBox) => {
    rect.current?.setBounds(toBounds(b));
    corners(b).forEach((c, i) => handles.current[i]?.setLatLng(c));
  };
  /** Chốt khung chọn trên bản đồ: làm tròn theo lưới, báo lên form, không tự phóng lại bản đồ. */
  const commit = (b: L.LatLngBounds) => {
    const s = snap(b);
    setLive(null); setLiveSea(null);
    if (!valid(s)) { place(cur.current); return; }
    const sh = share(s);
    if (sh != null && sh < MIN_SEA_SHARE) {
      // F2.1: khung chủ yếu là đất liền thì không nhận, trả khung về như cũ
      place(cur.current);
      rect.current?.setStyle({ color: BLUE });
      setReject(`Khung vừa chọn chủ yếu là đất liền (biển chỉ ≈ ${pct(sh)}, cần từ ${pct(MIN_SEA_SHARE)}). Hãy kéo khung ra phía biển.`);
      return;
    }
    setReject(null);
    fromMap.current = true;
    place(s);
    pick.current?.(s);
  };

  useEffect(() => {
    // Tắt hiệu ứng zoom: mỗi lần gõ tọa độ gọi fitBounds; đóng hộp thoại giữa lúc đang zoom làm Leaflet
    // đọc pane đã bị gỡ ("_leaflet_pos" undefined).
    map.current = L.map(el.current!, { zoomControl: true, attributionControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([12, 109.5], 6);
    if (TILE_URL) L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, ...TILE_OPTIONS }).addTo(map.current);
    if (SHOW_VN_LABELS) addVnLabels(map.current);
    return () => { map.current?.stop(); map.current?.remove(); map.current = null; rect.current = null; handles.current = []; };
  }, []);

  useEffect(() => { if (editable) loadLand().then(setLand).catch(() => setLand(null)); }, [editable]);
  useEffect(() => {
    rect.current?.setStyle({ color: sea != null && sea < MIN_SEA_SHARE ? RED : BLUE });
    if (sea !== undefined) onSeaShare?.(sea);
  }, [sea]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!valid(box)) { rect.current?.remove(); rect.current = null; return; }
    if (rect.current) rect.current.setBounds(toBounds(box));
    else rect.current = L.rectangle(toBounds(box), { color: sea != null && sea < MIN_SEA_SHARE ? RED : BLUE, weight: 2, fillOpacity: 0.12 }).addTo(m);
    corners(box).forEach((c, i) => handles.current[i]?.setLatLng(c));
    // Chọn trên bản đồ thì giữ nguyên khung nhìn; gõ tọa độ thì phóng tới khung mới.
    if (!fromMap.current) m.fitBounds(rect.current.getBounds(), { padding: [24, 24], animate: false });
    fromMap.current = false;
  }, [latMin, latMax, lonMin, lonMax]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4 góc kéo được để chỉnh khung (ẩn khi đang vẽ khung mới hoặc vùng đã khóa tọa độ).
  useEffect(() => {
    const m = map.current;
    if (!m || !editable || drawing || !valid(cur.current)) return;
    handles.current = corners(cur.current).map((c, i) => {
      const h = L.marker(c, { icon: handleIcon(i), draggable: true, keyboard: false, title: 'Kéo góc để chỉnh khung', zIndexOffset: 1000 }).addTo(m);
      const span = () => L.latLngBounds(corners(cur.current)[(i + 2) % 4], h.getLatLng());
      h.on('drag', () => { const b = span(); rect.current?.setBounds(b); preview(rect.current, b); });
      h.on('dragend', () => commit(span()));
      return h;
    });
    return () => { handles.current.forEach((h) => h.remove()); handles.current = []; };
  }, [editable, drawing, valid(box)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chế độ vẽ khung: kéo chuột (hoặc ngón tay) trên bản đồ; bản đồ tạm không kéo được.
  useEffect(() => {
    const m = map.current;
    const node = el.current;
    if (!drawing || !m || !node) return;
    m.dragging.disable(); m.boxZoom.disable(); m.doubleClickZoom.disable();
    node.style.cursor = 'crosshair'; node.style.touchAction = 'none';
    let start: L.LatLng | null = null;
    let ghost: L.Rectangle | null = null;
    const at = (e: PointerEvent) => m.mouseEventToLatLng(e);
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('.leaflet-control')) return;
      e.preventDefault(); e.stopPropagation();
      node.setPointerCapture(e.pointerId);
      start = at(e);
      ghost = L.rectangle(L.latLngBounds(start, start), { color: '#B45309', weight: 2, dashArray: '6 4', fillOpacity: 0.1, interactive: false }).addTo(m);
    };
    const move = (e: PointerEvent) => {
      if (!start || !ghost) return;
      const b = L.latLngBounds(start, at(e));
      ghost.setBounds(b);
      preview(ghost, b);
    };
    const up = (e: PointerEvent) => {
      if (!start) return;
      const end = at(e);
      const px = m.latLngToContainerPoint(start).distanceTo(m.latLngToContainerPoint(end));
      const b = L.latLngBounds(start, end);
      ghost?.remove(); ghost = null; start = null;
      if (px < 8) { setLive(null); setLiveSea(null); return; } // bấm nhầm, chưa kéo: vẫn ở chế độ vẽ
      commit(b);
      setDrawing(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setLive(null); setLiveSea(null); setDrawing(false); } };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    window.addEventListener('keydown', esc, true);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', esc, true);
      ghost?.remove();
      m.dragging.enable(); m.boxZoom.enable(); m.doubleClickZoom.enable();
      node.style.cursor = ''; node.style.touchAction = '';
    };
  }, [drawing]); // eslint-disable-line react-hooks/exhaustive-deps

  const view = (
    <div ref={el} role="region" aria-label="Xem trước khung vùng trên bản đồ"
      style={{ height: editable ? 360 : 220, borderRadius: 6, outline: drawing ? '3px solid #B45309' : undefined, outlineOffset: drawing ? -3 : undefined }} />
  );
  if (!editable) return view;
  const shown = live ?? box;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Button type="button" compact variant={drawing ? 'primary' : 'secondary'} icon={drawing ? 'close' : 'map'} aria-pressed={drawing} onClick={() => { setLive(null); setReject(null); setDrawing((d) => !d); }}>
          {drawing ? 'Hủy vẽ khung' : 'Vẽ khung trên bản đồ'}
        </Button>
        <span className="text-small text-muted">
          {drawing ? 'Giữ chuột và kéo một khung quanh vùng biển, nhả chuột để chọn (Esc để hủy).' : 'Phóng bản đồ tới vùng biển rồi bấm Vẽ khung; kéo 4 góc để chỉnh. Khung cần từ 50% là biển.'}
        </span>
      </div>
      {view}
      {valid(shown) && <Size b={shown} approx={live != null} sea={live ? (land ? liveSea : undefined) : sea} />}
      {reject && <p className="text-small" role="alert" style={{ margin: 0, color: RED }}>{reject}</p>}
    </div>
  );
}
