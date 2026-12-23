import { describe, expect, it } from 'vitest';
import { CLUSTER_COLORS, NOISE_COLOR, clusterColor } from '../../src/features/map/colors';

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const dist = (a: string, b: string) => Math.hypot(...rgb(a).map((v, k) => v - rgb(b)[k]));

describe('clusterColor', () => {
  it('giữ 9 màu Tableau cho 9 cụm đầu, nhiễu màu xám', () => {
    expect(CLUSTER_COLORS.map((_, i) => clusterColor(i))).toEqual(CLUSTER_COLORS);
    expect(clusterColor(-1)).toBe(NOISE_COLOR);
  });

  it('không lặp màu trong 200 cụm đầu, mã hex hợp lệ', () => {
    const colors = Array.from({ length: 200 }, (_, i) => clusterColor(i));
    expect(new Set(colors).size).toBe(200);
    colors.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/i));
  });

  it('cụm liền số và màu nhiễu đủ khác nhau', () => {
    for (let i = 0; i < 60; i++) {
      expect(dist(clusterColor(i), NOISE_COLOR), `cụm ${i} so với nhiễu`).toBeGreaterThan(40);
      expect(dist(clusterColor(i), clusterColor(i + 1)), `cụm ${i} và ${i + 1}`).toBeGreaterThan(60);
    }
  });

  it('gọi lại cho cùng màu', () => {
    expect(clusterColor(25)).toBe(clusterColor(25));
  });
});
