// Thang màu dữ liệu bản đồ (tách khỏi màu thương hiệu, DESIGN.md mục 10).
const TEMP = ['#313695', '#4575B4', '#74ADD1', '#ABD9E9', '#E0F3F8', '#FEE090', '#FDAE61', '#F46D43', '#D73027', '#A50026'];
const SALT = ['#FFFFD9', '#EDF8B1', '#C7E9B4', '#7FCDBB', '#41B6C4', '#1D91C0', '#225EA8', '#253494', '#081D58'];
export const CLUSTER_COLORS = ['#4E79A7', '#F28E2B', '#59A14F', '#E15759', '#76B7B2', '#EDC948', '#B07AA1', '#FF9DA7', '#9C755F'];
export const NOISE_COLOR = '#9AA0AC';

export type Variable = 't' | 's';
export const SCALES: Record<Variable, string[]> = { t: TEMP, s: SALT };
export const VAR_LABEL: Record<Variable, string> = { t: 'Nhiệt độ', s: 'Độ mặn' };
export const VAR_UNIT: Record<Variable, string> = { t: '°C', s: 'PSU' };

function hex(c: string) { return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); }
function toHex(rgb: number[]) { return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); }

export function colorFor(value: number, [min, max]: [number, number], scale: string[]): string {
  const x = Math.min(1, Math.max(0, (value - min) / (max - min || 1))) * (scale.length - 1);
  const i = Math.min(scale.length - 2, Math.floor(x));
  const f = x - i;
  const a = hex(scale[i]), b = hex(scale[i + 1]);
  return toHex(a.map((v, k) => v + (b[k] - v) * f));
}

function hslHex(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return toHex([f(0), f(8), f(4)]);
}

const generated: string[] = [];

/**
 * Màu của cụm, không lặp giữa các cụm (Δ của F4.5 cho 20-30 cụm; trước đây quay vòng 9 màu nên cụm 1, 10, 19 trùng màu).
 * 9 cụm đầu giữ bảng Tableau; từ cụm 10 sinh màu theo góc vàng 137,5° (nhãn liền nhau, thường nằm kề nhau, lệch sắc độ xa)
 * và luân phiên 3 độ sáng; độ bão hòa cao để không lẫn với màu xám của nhiễu.
 */
export function clusterColor(label: number): string {
  if (label < 0) return NOISE_COLOR;
  if (label < CLUSTER_COLORS.length) return CLUSTER_COLORS[label];
  const i = label - CLUSTER_COLORS.length;
  return (generated[i] ??= hslHex((20 + i * 137.508) % 360, 0.62, [0.5, 0.68, 0.36][i % 3]));
}
export const gradientCss = (scale: string[]) => `linear-gradient(90deg, ${scale.join(', ')})`;
