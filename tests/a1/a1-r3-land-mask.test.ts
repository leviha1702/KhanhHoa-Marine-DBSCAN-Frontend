import { describe, expect, it } from 'vitest';
import { loadLand, MIN_SEA_SHARE, seaShare } from '../../src/features/map/land';

// A1 vòng 3 · N13 (F2.1): mặt nạ đất liền ước lượng tỷ lệ biển của khung vùng. Kiểm biên: khung biển, khung đất,
// khung ngoài/vắt qua mép cửa sổ dữ liệu, khung nhỏ hơn 1 ô, khung suy biến, tốc độ lúc kéo.
const box = (latMin: number, latMax: number, lonMin: number, lonMax: number) => ({ latMin, latMax, lonMin, lonMax });

describe('seaShare', async () => {
  const mask = await loadLand();

  it('cuaSo_vaNguong', () => {
    expect(mask.window).toEqual([98, -3, 125, 27]);
    expect(MIN_SEA_SHARE).toBe(0.5);
    expect(loadLand()).toBe(loadLand()); // nạp 1 lần
  });

  it('khanhHoa_chuYeuLaBien', () => {
    const s = seaShare(mask, box(10.5, 13.5, 108.8333, 111.5))!;
    expect(s).toBeGreaterThan(0.8);
    expect(s).toBeLessThan(1);
  });

  it('bienKhoi_100PhanTram', () => {
    expect(seaShare(mask, box(14, 15, 113, 114))).toBe(1);
  });

  it('tayNguyen_chuYeuLaDat_biChan', () => {
    const s = seaShare(mask, box(12, 14, 107.5, 108.5))!;
    expect(s).toBeLessThan(MIN_SEA_SHARE);
  });

  it('dongBangSongCuuLong_chuYeuLaDat', () => {
    expect(seaShare(mask, box(9.5, 10.5, 105.5, 106.5))!).toBeLessThan(MIN_SEA_SHARE);
  });

  it('ngoaiCuaSo_null', () => {
    expect(seaShare(mask, box(30, 31, 130, 131))).toBeNull();
  });

  // Khung vắt qua mép cửa sổ (vd. lấn sang lục địa phía tây 98°E) trả null → form cho lưu mà không kiểm đất liền.
  it('vatQuaMepCuaSo_null_khongKiemDuoc', () => {
    expect(seaShare(mask, box(20, 22, 97, 100))).toBeNull();
  });

  it('khungNhoHonMotO_vanCoKetQua', () => {
    const s = seaShare(mask, box(12, 12.02, 110, 110.02));
    expect(s).toBe(1);
  });

  it('khungSuyBien_khongNem', () => {
    expect(() => seaShare(mask, box(12, 12, 110, 110))).not.toThrow();
  });

  it('khungLon_gioiHanSoMau_nhanh', () => {
    const t = performance.now();
    const s = seaShare(mask, box(0, 25, 100, 124), 600);
    expect(performance.now() - t).toBeLessThan(500);
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(1);
  });
});
