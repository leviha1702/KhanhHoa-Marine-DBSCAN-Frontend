import L from 'leaflet';

/**
 * N14: biên giới quốc gia trên đất liền (Natural Earth 1:10m, public domain, lọc theo quan điểm Việt Nam;
 * tạo bằng scripts/build-borders.py). Chỉ có đường trên đất liền, không có đường trên biển.
 * Vẽ SVG trong pane riêng: trên lớp ô (390), dưới nhãn tiếng Việt (640). Nét đứt có viền mờ để nổi trên mọi nền.
 */
let cache: Promise<[number, number][][]> | null = null;

function load(): Promise<[number, number][][]> {
  cache ??= import('./data/borders-bien-dong.json').then(({ default: d }) =>
    (d.lines as number[][]).map((pts) => {
      const out: [number, number][] = [];
      for (let i = 0; i < pts.length; i += 2) out.push([pts[i + 1], pts[i]]);
      return out;
    }));
  return cache;
}

export type BorderStyle = { line: string; halo: string };

/** Thêm lớp biên giới; trả về hàm gỡ và hàm đổi màu theo chế độ sáng/tối. */
export function addBorders(map: L.Map, style: BorderStyle): { remove: () => void; restyle: (s: BorderStyle) => void } {
  if (!map.getPane('borders')) {
    const pane = map.createPane('borders');
    pane.style.zIndex = '395';
    pane.style.pointerEvents = 'none';
  }
  const renderer = L.svg({ pane: 'borders', padding: 0.3 });
  let halo: L.Polyline | null = null, line: L.Polyline | null = null, gone = false, cur = style;
  load().then((lines) => {
    if (gone) return;
    halo = L.polyline(lines, { renderer, pane: 'borders', color: cur.halo, weight: 3.5, opacity: 0.55, interactive: false }).addTo(map);
    line = L.polyline(lines, { renderer, pane: 'borders', color: cur.line, weight: 1.4, opacity: 0.95, dashArray: '6 3 1.5 3', interactive: false, className: 'country-borders' }).addTo(map);
  }).catch(() => { /* thiếu dữ liệu biên giới: bản đồ vẫn dùng được */ });
  return {
    remove: () => { gone = true; halo?.remove(); line?.remove(); if (map.hasLayer(renderer)) map.removeLayer(renderer); },
    restyle: (s) => { cur = s; halo?.setStyle({ color: s.halo }); line?.setStyle({ color: s.line }); },
  };
}
