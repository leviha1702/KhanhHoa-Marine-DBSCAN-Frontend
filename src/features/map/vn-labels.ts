import L from 'leaflet';

/**
 * Nhãn địa danh tiếng Việt vẽ trên nền bản đồ không chữ (tiles.ts). Nền OSM ghi tên Hoàng Sa, Trường Sa theo chữ Trung Quốc
 * nên không dùng; ở đây ghi đúng Quần đảo Hoàng Sa, Quần đảo Trường Sa thuộc Việt Nam và tên tiếng Việt các nơi khác.
 * minZoom: chỉ hiện từ mức phóng này để bản đồ không rối khi thu nhỏ.
 */
type Kind = 'archipelago' | 'sea' | 'country' | 'city' | 'island';
type Label = { name: string; lat: number; lon: number; kind: Kind; minZoom: number; note?: string };

export const VN_LABELS: Label[] = [
  { name: 'Quần đảo Hoàng Sa', note: '(Việt Nam)', lat: 16.5, lon: 112.0, kind: 'archipelago', minZoom: 4 },
  { name: 'Quần đảo Trường Sa', note: '(Việt Nam)', lat: 9.9, lon: 114.2, kind: 'archipelago', minZoom: 4 },
  { name: 'BIỂN ĐÔNG', lat: 13.6, lon: 115.6, kind: 'sea', minZoom: 4 },
  { name: 'Vịnh Bắc Bộ', lat: 20.0, lon: 107.6, kind: 'sea', minZoom: 5 },
  { name: 'Vịnh Thái Lan', lat: 10.0, lon: 102.3, kind: 'sea', minZoom: 5 },
  { name: 'VIỆT NAM', lat: 14.6, lon: 107.6, kind: 'country', minZoom: 4 },
  { name: 'LÀO', lat: 19.2, lon: 102.8, kind: 'country', minZoom: 5 },
  { name: 'CAMPUCHIA', lat: 12.7, lon: 104.9, kind: 'country', minZoom: 5 },
  { name: 'THÁI LAN', lat: 15.6, lon: 101.0, kind: 'country', minZoom: 5 },
  { name: 'TRUNG QUỐC', lat: 23.6, lon: 108.6, kind: 'country', minZoom: 5 },
  { name: 'PHILIPPINES', lat: 12.6, lon: 122.6, kind: 'country', minZoom: 5 },
  { name: 'Hà Nội', lat: 21.03, lon: 105.85, kind: 'city', minZoom: 5 },
  { name: 'TP. Hồ Chí Minh', lat: 10.78, lon: 106.7, kind: 'city', minZoom: 5 },
  { name: 'Đà Nẵng', lat: 16.05, lon: 108.2, kind: 'city', minZoom: 5 },
  { name: 'Nha Trang', lat: 12.24, lon: 109.19, kind: 'city', minZoom: 6 },
  { name: 'Quy Nhơn', lat: 13.78, lon: 109.22, kind: 'city', minZoom: 6 },
  { name: 'Hải Phòng', lat: 20.86, lon: 106.68, kind: 'city', minZoom: 6 },
  { name: 'Huế', lat: 16.46, lon: 107.59, kind: 'city', minZoom: 6 },
  { name: 'Vũng Tàu', lat: 10.35, lon: 107.08, kind: 'city', minZoom: 6 },
  { name: 'Phan Thiết', lat: 10.93, lon: 108.1, kind: 'city', minZoom: 6 },
  { name: 'Cần Thơ', lat: 10.03, lon: 105.78, kind: 'city', minZoom: 6 },
  { name: 'Vinh', lat: 18.67, lon: 105.68, kind: 'city', minZoom: 7 },
  { name: 'Đồng Hới', lat: 17.47, lon: 106.62, kind: 'city', minZoom: 7 },
  { name: 'Quảng Ngãi', lat: 15.12, lon: 108.8, kind: 'city', minZoom: 7 },
  { name: 'Tuy Hòa', lat: 13.09, lon: 109.3, kind: 'city', minZoom: 7 },
  { name: 'Cam Ranh', lat: 11.92, lon: 109.16, kind: 'city', minZoom: 7 },
  { name: 'Phan Rang - Tháp Chàm', lat: 11.57, lon: 108.99, kind: 'city', minZoom: 7 },
  { name: 'Rạch Giá', lat: 10.01, lon: 105.08, kind: 'city', minZoom: 7 },
  { name: 'Cà Mau', lat: 9.18, lon: 105.15, kind: 'city', minZoom: 7 },
  { name: 'Thanh Hóa', lat: 19.8, lon: 105.78, kind: 'city', minZoom: 7 },
  { name: 'Phú Quốc', lat: 10.23, lon: 103.96, kind: 'island', minZoom: 6 },
  { name: 'Côn Đảo', lat: 8.69, lon: 106.61, kind: 'island', minZoom: 6 },
  { name: 'Lý Sơn', lat: 15.38, lon: 109.12, kind: 'island', minZoom: 7 },
  { name: 'Phú Quý', lat: 10.52, lon: 108.94, kind: 'island', minZoom: 7 },
  { name: 'Bạch Long Vĩ', lat: 20.13, lon: 107.72, kind: 'island', minZoom: 7 },
  { name: 'Cồn Cỏ', lat: 17.16, lon: 107.34, kind: 'island', minZoom: 8 },
];

// N14: nền ảnh vệ tinh (tối, nhiều màu) nên chữ sáng, viền tối, đọc được cả chế độ sáng và tối.
const HALO = 'text-shadow:0 0 2px #05101C,0 0 2px #05101C,0 0 3px #05101C,0 0 5px rgba(5,16,28,.8)';
const STYLE: Record<Kind, string> = {
  archipelago: 'font-size:13px;font-weight:700;color:#FFFFFF',
  sea: 'font-size:15px;font-style:italic;letter-spacing:.12em;color:#BFE3FF',
  country: 'font-size:12px;font-weight:600;letter-spacing:.14em;color:#E5E7EB',
  city: 'font-size:12px;font-weight:600;color:#FFFFFF',
  island: 'font-size:11px;font-weight:600;color:#F1F5F9',
};
const DOT = '<span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#FFFFFF;margin-right:4px;vertical-align:middle;box-shadow:0 0 0 1.5px #05101C"></span>';

function icon(l: Label) {
  const dot = l.kind === 'city' || l.kind === 'island' ? DOT : '';
  const note = l.note ? `<br><span style="font-size:11px;font-weight:600">${l.note}</span>` : '';
  return L.divIcon({
    className: 'vn-label', iconSize: [0, 0],
    html: `<span style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;text-align:center;line-height:1.2;font-family:inherit;${HALO};${STYLE[l.kind]}">${dot}${l.name}${note}</span>`,
  });
}

/** Thêm lớp nhãn tiếng Việt lên bản đồ (pane riêng trên lớp ô, không bắt chuột); trả về hàm gỡ. */
export function addVnLabels(map: L.Map): () => void {
  if (!map.getPane('vn-labels')) {
    const pane = map.createPane('vn-labels');
    pane.style.zIndex = '640';
    pane.style.pointerEvents = 'none';
  }
  const markers = VN_LABELS.map((l) => ({ l, m: L.marker([l.lat, l.lon], { icon: icon(l), pane: 'vn-labels', interactive: false, keyboard: false }) }));
  const sync = () => {
    const z = map.getZoom();
    for (const { l, m } of markers) {
      const on = z >= l.minZoom;
      if (on && !map.hasLayer(m)) m.addTo(map);
      else if (!on && map.hasLayer(m)) m.remove();
    }
  };
  sync();
  map.on('zoomend', sync);
  return () => { map.off('zoomend', sync); markers.forEach(({ m }) => m.remove()); };
}
