import type { CellTuple } from '../../services/types';

type Seg = [[number, number], [number, number]];

/**
 * Đường ranh giới giữa các vùng màu (cụm): cạnh chung của hai ô kề nhau khác màu, và cạnh ngoài của ô có màu
 * giáp ô không màu hoặc ngoài lưới. Ô kề tìm theo tọa độ (làm tròn theo bước lưới), không dựa vào thứ tự hàng/cột.
 */
export function zoneBorders(cells: CellTuple[], colors: (string | null)[], step: number): Seg[] {
  const key = (lat: number, lon: number) => `${Math.round(lat / step)},${Math.round(lon / step)}`;
  const at = new Map<string, number>();
  cells.forEach((c, i) => at.set(key(c[3], c[4]), i));
  const h = step / 2;
  const out: Seg[] = [];
  cells.forEach((c, i) => {
    const mine = colors[i];
    if (!mine) return;
    const [lat, lon] = [c[3], c[4]];
    const sides: { dLat: number; dLon: number; seg: Seg }[] = [
      { dLat: 0, dLon: step, seg: [[lat - h, lon + h], [lat + h, lon + h]] },
      { dLat: step, dLon: 0, seg: [[lat + h, lon - h], [lat + h, lon + h]] },
      { dLat: 0, dLon: -step, seg: [[lat - h, lon - h], [lat + h, lon - h]] },
      { dLat: -step, dLon: 0, seg: [[lat - h, lon - h], [lat - h, lon + h]] },
    ];
    sides.forEach(({ dLat, dLon, seg }, k) => {
      const j = at.get(key(lat + dLat, lon + dLon));
      const other = j == null ? null : colors[j];
      // Cạnh giữa hai ô có màu chỉ vẽ một lần (từ phía phải/trên); cạnh giáp ô trống vẽ từ ô có màu.
      if (other && (k >= 2 || other === mine)) return;
      if (!other || other !== mine) out.push(seg);
    });
  });
  return out;
}
