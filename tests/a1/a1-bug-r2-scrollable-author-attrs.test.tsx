import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SkeletonRows } from '../../src/components/States';
import { useScrollableRegions } from '../../src/hooks/useScrollableRegions';

// BUG-R2-A1-1 (tái hiện, ĐỎ cho tới khi sửa): khung .table-wrap có role/aria-label do tác giả đặt (SkeletonRows: role="status",
// aria-label="Đang tải bảng") bị hook xóa role và aria-label khi khung hết tràn, dù hook không phải nơi thêm chúng.

let roCb: ((e: { target: Element }[]) => void) | null = null;
class FakeRo {
  constructor(cb: (e: { target: Element }[]) => void) { roCb = cb; }
  observe() {}
  disconnect() {}
}
function size(el: HTMLElement, sw: number, cw: number) {
  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => sw });
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => cw });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 10 });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => 10 });
}
function Host() { useScrollableRegions(); return null; }

beforeEach(() => vi.stubGlobal('ResizeObserver', FakeRo));
afterEach(() => vi.unstubAllGlobals());

it('skeletonRows_tranRoiHetTran_vanGiuRoleStatusVaNhan', () => {
  const { container } = render(<SkeletonRows rows={2} cols={2} />);
  const wrap = container.querySelector<HTMLElement>('.table-wrap')!;
  size(wrap, 800, 300);
  render(<Host />);
  expect(wrap.getAttribute('role')).toBe('status');

  size(wrap, 300, 300);
  roCb!([{ target: wrap }]);

  expect(wrap.getAttribute('role')).toBe('status');
  expect(wrap.getAttribute('aria-label')).toBe('Đang tải bảng');
});
