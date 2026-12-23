import { describe, expect, it } from 'vitest';
import { fmt, fmtInt, fmtMonth, fmtMs, fmtPct, monthRange } from '../../src/utils/format';
import { inSeason } from '../../src/utils/seasons';
import { mean } from '../../src/utils/math';

describe('fmt', () => {
  it.each([
    ['null', null, '-'],
    ['undefined', undefined, '-'],
    ['NaN', Number.NaN, '-'],
    ['số thập phân, dấu phẩy kiểu Việt Nam', 29.054, '29,05'],
    ['số âm', -0.177, '-0,18'],
  ])('fmt_%s', (_name, input, expected) => {
    expect(fmt(input as number | null | undefined)).toBe(expected);
  });

  it('fmt_soChuSoTuyChon_lamTronDung', () => {
    expect(fmt(26.84, 1)).toBe('26,8');
  });
});

describe('fmtInt, fmtPct, fmtMs, fmtMonth', () => {
  it('fmtInt_soLon_coDauChamNgan', () => {
    expect(fmtInt(64560)).toBe('64.560');
  });
  it('fmtInt_null_traGachNgang', () => {
    expect(fmtInt(null)).toBe('-');
  });
  it('fmtPct_tyLe_nhan100', () => {
    expect(fmtPct(0.125)).toBe('12,5%');
  });
  it('fmtMs_duoi1000_hienMs', () => {
    expect(fmtMs(35)).toBe('35 ms');
  });
  it('fmtMs_tu1000_hienGiay', () => {
    expect(fmtMs(1300)).toBe('1,3 giây');
  });
  it('fmtMonth_yyyyMm_thanhMmYyyy', () => {
    expect(fmtMonth('2024-12')).toBe('12/2024');
  });
});

describe('monthRange (KT-TH-07)', () => {
  it('monthRange_motThang', () => {
    expect(monthRange('2024-10', '2024-10')).toEqual(['2024-10']);
  });
  it('monthRange_quaNam', () => {
    expect(monthRange('2023-11', '2024-02')).toEqual(['2023-11', '2023-12', '2024-01', '2024-02']);
  });
  it('monthRange_namNam_60Thang', () => {
    expect(monthRange('2020-01', '2024-12')).toHaveLength(60);
  });
  it('monthRange_tuSauDen_rong', () => {
    expect(monthRange('2024-12', '2024-01')).toEqual([]);
  });
});

describe('inSeason (N1)', () => {
  it.each([
    ['2024-11', 'ne', true],
    ['2024-04', 'ne', true],
    ['2024-05', 'ne', false],
    ['2024-05', 'sw', true],
    ['2024-10', 'sw', true],
    ['2024-11', 'sw', false],
    ['2024-07', 'all', true],
  ] as const)('inSeason_%s_%s_%s', (month, season, expected) => {
    expect(inSeason(month, season)).toBe(expected);
  });
});

describe('mean', () => {
  it('mean_mangRong_tra0', () => {
    expect(mean([])).toBe(0);
  });
  it('mean_bonSo_trungBinh', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });
});
