import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { TILE_ATTRIBUTION, TILE_URL } from './tiles';

/** F2.1 vẽ khung vùng lên bản đồ để quản trị viên xác nhận trước khi lưu. */
export default function BBoxPreview({ latMin, latMax, lonMin, lonMax }: { latMin: number; latMax: number; lonMin: number; lonMax: number }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const rect = useRef<L.Rectangle | null>(null);
  useEffect(() => {
    // Tắt hiệu ứng zoom: mỗi lần gõ tọa độ gọi fitBounds; đóng hộp thoại giữa lúc đang zoom làm Leaflet
    // đọc pane đã bị gỡ ("_leaflet_pos" undefined).
    map.current = L.map(el.current!, { zoomControl: true, attributionControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([12, 109.5], 6);
    if (TILE_URL) L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(map.current);
    return () => { map.current?.stop(); map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    rect.current?.remove();
    const ok = [latMin, latMax, lonMin, lonMax].every(Number.isFinite) && latMin < latMax && lonMin < lonMax;
    if (!ok || !map.current) return;
    rect.current = L.rectangle([[latMin, lonMin], [latMax, lonMax]], { color: '#0E7490', weight: 2, fillOpacity: 0.12 }).addTo(map.current);
    map.current.fitBounds(rect.current.getBounds(), { padding: [20, 20], animate: false });
  }, [latMin, latMax, lonMin, lonMax]);
  return <div ref={el} style={{ height: 220 }} role="img" aria-label="Xem trước khung vùng trên bản đồ" />;
}
