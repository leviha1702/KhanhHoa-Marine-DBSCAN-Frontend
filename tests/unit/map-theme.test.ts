import { describe, expect, it } from 'vitest';
import { MAP_THEME_KEY, readMapThemeMode, setMapThemeMode, themeAt } from '../../src/features/map/useDayNight';
import { zoneBorders } from '../../src/features/map/zones';
import type { CellTuple } from '../../src/services/types';

describe('themeAt (N14 sáng/tối theo giờ)', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 23, h, m);
  it('themeAt_0600_sang', () => expect(themeAt(at(6))).toBe('day'));
  it('themeAt_1759_sang', () => expect(themeAt(at(17, 59))).toBe('day'));
  it('themeAt_1800_toi', () => expect(themeAt(at(18))).toBe('night'));
  it('themeAt_0559_toi', () => expect(themeAt(at(5, 59))).toBe('night'));
  it('themeAt_0000_toi', () => expect(themeAt(at(0))).toBe('night'));
});

describe('zoneBorders (N14 ranh giới cụm)', () => {
  const step = 1;
  // Lưới 2x2: [id, hàng, cột, lat, lon]
  const cells: CellTuple[] = [[1, 0, 0, 0, 0], [2, 0, 1, 0, 1], [3, 1, 0, 1, 0], [4, 1, 1, 1, 1]];

  it('zoneBorders_motMau_chiVienNgoai', () => {
    // 4 ô cùng màu: không có cạnh trong, chỉ 8 cạnh ngoài
    expect(zoneBorders(cells, ['#a', '#a', '#a', '#a'], step)).toHaveLength(8);
  });

  it('zoneBorders_haiCotKhacMau_themMotDuongGiua', () => {
    // cột trái #a, cột phải #b: 8 cạnh ngoài + 2 cạnh giữa (mỗi cạnh chung vẽ đúng 1 lần)
    const segs = zoneBorders(cells, ['#a', '#b', '#a', '#b'], step);
    expect(segs).toHaveLength(10);
    const middle = segs.filter(([[, lon1], [, lon2]]) => lon1 === 0.5 && lon2 === 0.5);
    expect(middle).toHaveLength(2);
  });

  it('zoneBorders_oKhongMau_khongVeVaVienOGiap', () => {
    // ô 4 không màu: không vẽ cạnh nào của ô 4 từ phía nó; ô 2 và ô 3 có viền giáp ô 4
    const segs = zoneBorders(cells, ['#a', '#a', '#a', null], step);
    expect(segs).toHaveLength(8);
  });

  it('zoneBorders_khongCoMau_rong', () => {
    expect(zoneBorders(cells, [null, null, null, null], step)).toEqual([]);
  });
});

describe('chế độ bản đồ người dùng chọn (N14)', () => {
  it('readMapThemeMode_chuaChon_tuDong', () => {
    localStorage.removeItem(MAP_THEME_KEY);
    expect(readMapThemeMode()).toBe('auto');
  });
  it('setMapThemeMode_toi_nhoTrongLocalStorage', () => {
    setMapThemeMode('night');
    expect(localStorage.getItem(MAP_THEME_KEY)).toBe('night');
    expect(readMapThemeMode()).toBe('night');
  });
  it('setMapThemeMode_tuDong_xoaLuaChon', () => {
    setMapThemeMode('day');
    setMapThemeMode('auto');
    expect(localStorage.getItem(MAP_THEME_KEY)).toBeNull();
    expect(readMapThemeMode()).toBe('auto');
  });
  it('readMapThemeMode_giaTriLa_tuDong', () => {
    localStorage.setItem(MAP_THEME_KEY, 'tim');
    expect(readMapThemeMode()).toBe('auto');
  });
});

describe('dữ liệu biên giới (N14)', async () => {
  const { default: d } = await import('../../src/features/map/data/borders-bien-dong.json');
  const lines = d.lines as number[][];
  const pts = lines.flatMap((l) => l.flatMap((_, i) => (i % 2 ? [] : [[l[i], l[i + 1]] as const])));
  const within = ([x0, y0, x1, y1]: number[]) => pts.filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);

  it('bienGioi_coDuongVietTrungVietLaoVietCampuchia', () => {
    expect(within([102, 8.5, 109, 23.5]).length).toBeGreaterThan(100);
  });
  it('bienGioi_khongCoDiemQuanhHoangSa', () => {
    expect(within([110.5, 15.3, 113.2, 17.4])).toEqual([]);
  });
  it('bienGioi_khongCoDiemQuanhTruongSa', () => {
    expect(within([111, 6.5, 117, 12])).toEqual([]);
  });
  it('bienGioi_khongCoDiemGiuaBienDong', () => {
    expect(within([110, 5, 118, 20])).toEqual([]);
  });
});
