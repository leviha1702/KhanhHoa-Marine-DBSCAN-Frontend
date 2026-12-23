import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useScrollableRegions } from '../../src/hooks/useScrollableRegions';

// BUG-R2-04: <ul class="table-wrap"> tràn (trang Thông báo 360px) nhận focus nhưng giữ vai trò danh sách (axe `listitem`).

class FakeRo { observe() {} disconnect() {} }
function Host() { useScrollableRegions(); return null; }

beforeEach(() => vi.stubGlobal('ResizeObserver', FakeRo));
afterEach(() => vi.unstubAllGlobals());

it('danhSachUlTran_nhanFocus_khongDoiThanhRegion', () => {
  const { container } = render(<ul className="table-wrap"><li>Thông báo 1</li></ul>);
  const ul = container.querySelector<HTMLElement>('ul')!;
  Object.defineProperty(ul, 'scrollWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(ul, 'clientWidth', { configurable: true, get: () => 300 });
  render(<Host />);

  expect(ul.tabIndex).toBe(0);
  expect(ul.hasAttribute('role')).toBe(false);
  expect(ul.getAttribute('aria-label')).toBeTruthy();
});
