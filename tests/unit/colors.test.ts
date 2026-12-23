import { describe, expect, it } from 'vitest';
import { clusterColor, colorFor, NOISE_COLOR, SCALES } from '../../src/features/map/colors';

describe('colorFor (chú giải F6.2)', () => {
  const range: [number, number] = [26, 31];

  it('colorFor_giaTriBangMin_mauDauThang', () => {
    expect(colorFor(26, range, SCALES.t)).toBe('#313695');
  });
  it('colorFor_giaTriBangMax_mauCuoiThang', () => {
    expect(colorFor(31, range, SCALES.t)).toBe('#a50026');
  });
  it('colorFor_nhoHonMin_kepVeMauDau', () => {
    expect(colorFor(10, range, SCALES.t)).toBe('#313695');
  });
  it('colorFor_lonHonMax_kepVeMauCuoi', () => {
    expect(colorFor(99, range, SCALES.t)).toBe('#a50026');
  });
  it('colorFor_minBangMax_khongNaN', () => {
    expect(colorFor(30, [30, 30], SCALES.s)).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('colorFor_giuaHaiMoc_noiSuyTuyenTinh', () => {
    // thang 2 màu #000000 -> #ffffff, điểm giữa = #808080 (làm tròn 127,5 -> 128)
    expect(colorFor(5, [0, 10], ['#000000', '#ffffff'])).toBe('#808080');
  });
});

describe('clusterColor (F6.3)', () => {
  it('clusterColor_nhanAm_mauNhieuXam', () => {
    expect(clusterColor(-1)).toBe(NOISE_COLOR);
  });
  // fa2c39d (F6.3): bỏ quay vòng 9 màu; 9 cụm đầu giữ bảng Tableau, từ cụm 10 sinh màu riêng, 30 cụm không trùng màu.
  it('clusterColor_vuotSoMau_khongLapMau', () => {
    const colors = Array.from({ length: 30 }, (_, i) => clusterColor(i));
    expect(new Set(colors).size).toBe(30);
    expect(colors).not.toContain(NOISE_COLOR);
    for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    expect(clusterColor(9)).toBe(clusterColor(9));
  });
});
