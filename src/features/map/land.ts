/**
 * Mặt nạ đất liền gần đúng (Natural Earth 1:10m Land, public domain; tạo bằng scripts/build-land-mask.py)
 * để form khai báo vùng (F2.1) ước lượng tỷ lệ biển trong khung và chặn khung chủ yếu là đất.
 * Chỉ phủ cửa sổ Biển Đông và lân cận; ngoài cửa sổ trả null (không biết).
 */
export type Box = { latMin: number; latMax: number; lonMin: number; lonMax: number };
type Ring = { pts: number[]; x0: number; y0: number; x1: number; y1: number };
type Poly = { rings: Ring[]; x0: number; y0: number; x1: number; y1: number };
export type LandMask = { window: [number, number, number, number]; polys: Poly[] };

/** Khung có ít hơn tỷ lệ biển này thì bị chặn. */
export const MIN_SEA_SHARE = 0.5;
const STEP = 1 / 12;

let cache: Promise<LandMask> | null = null;

export function loadLand(): Promise<LandMask> {
  cache ??= import('./data/land-bien-dong.json').then(({ default: d }) => ({
    window: d.window as LandMask['window'],
    polys: (d.polys as number[][][]).map((rs) => {
      const rings = rs.map((pts) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
        return { pts, x0, y0, x1, y1 };
      });
      return { rings, x0: rings[0].x0, y0: rings[0].y0, x1: rings[0].x1, y1: rings[0].y1 };
    }),
  }));
  return cache;
}

function inRing(r: Ring, x: number, y: number): boolean {
  if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1) return false;
  const p = r.pts;
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const yi = p[i + 1], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < ((p[j] - p[i]) * (y - yi)) / (yj - yi) + p[i]) inside = !inside;
  }
  return inside;
}

function isLand(polys: Poly[], x: number, y: number): boolean {
  for (const pl of polys) {
    if (x < pl.x0 || x > pl.x1 || y < pl.y0 || y > pl.y1) continue;
    let inside = false;
    for (const r of pl.rings) if (inRing(r, x, y)) inside = !inside; // vòng trong (hồ) đảo lại
    if (inside) return true;
  }
  return false;
}

/** Tỷ lệ tâm ô lưới 1/12° là biển trong khung (0-1); null khi khung ra ngoài vùng có dữ liệu bờ biển. maxSamples nhỏ để tính nhanh lúc đang kéo. */
export function seaShare(mask: LandMask, b: Box, maxSamples = 4000): number | null {
  const [w, s, e, n] = mask.window;
  if (b.lonMin < w || b.lonMax > e || b.latMin < s || b.latMax > n) return null;
  const rows = Math.max(1, Math.round((b.latMax - b.latMin) / STEP));
  const cols = Math.max(1, Math.round((b.lonMax - b.lonMin) / STEP));
  const stride = Math.max(1, Math.ceil(Math.sqrt((rows * cols) / maxSamples)));
  const polys = mask.polys.filter((p) => p.x1 >= b.lonMin && p.x0 <= b.lonMax && p.y1 >= b.latMin && p.y0 <= b.latMax);
  let sea = 0, total = 0;
  for (let i = 0; i < rows; i += stride) {
    const y = b.latMin + (i + 0.5) * ((b.latMax - b.latMin) / rows);
    for (let j = 0; j < cols; j += stride) {
      const x = b.lonMin + (j + 0.5) * ((b.lonMax - b.lonMin) / cols);
      total++;
      if (!isLand(polys, x, y)) sea++;
    }
  }
  return total ? sea / total : null;
}
