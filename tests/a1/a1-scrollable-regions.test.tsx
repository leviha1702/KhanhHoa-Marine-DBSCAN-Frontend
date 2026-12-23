import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollableRegions } from '../../src/hooks/useScrollableRegions';

// Kiểm thử 7 tầng vòng 2 (A1): BUG-R1-07, hook gắn tabindex/role/nhãn cho khung .table-wrap tràn (WCAG 2.1.1).
// jsdom không có bố cục: kích thước giả bằng thuộc tính data-sw/data-cw; ResizeObserver giả giữ callback để gọi tay.

type RoCallback = (entries: { target: Element }[]) => void;
const observers: FakeRo[] = [];
class FakeRo {
  cb: RoCallback;
  targets = new Set<Element>();
  disconnected = false;
  constructor(cb: RoCallback) { this.cb = cb; observers.push(this); }
  observe(el: Element) { this.targets.add(el); }
  unobserve(el: Element) { this.targets.delete(el); }
  disconnect() { this.disconnected = true; this.targets.clear(); }
  fire(el: Element) { this.cb([{ target: el }]); }
}

function size(el: HTMLElement, sw: number, cw: number, sh = 10, ch = 10) {
  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => sw });
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => cw });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => sh });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => ch });
}

function Host() {
  useScrollableRegions();
  return null;
}

function addWrap(html: string, sw: number, cw: number, sh = 10, ch = 10): HTMLElement {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  const el = holder.firstElementChild as HTMLElement;
  size(el, sw, cw, sh, ch);
  document.body.appendChild(el);
  return el;
}

beforeEach(() => {
  observers.length = 0;
  vi.stubGlobal('ResizeObserver', FakeRo);
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('useScrollableRegions (BUG-R1-07)', () => {
  it('khungTranNgang_coTabindexRoleVaNhanTuCaption', () => {
    const el = addWrap('<div class="table-wrap"><table><caption> Danh sách vùng </caption></table></div>', 800, 300);
    render(<Host />);
    expect(el.getAttribute('tabindex')).toBe('0');
    expect(el.getAttribute('role')).toBe('region');
    expect(el.getAttribute('aria-label')).toBe('Danh sách vùng');
    expect(el.dataset.scrollRegion).toBe('auto');
  });

  it('khungTranDoc_khongCaption_dungNhanMacDinh', () => {
    const el = addWrap('<div class="table-wrap"><table></table></div>', 100, 100, 900, 200);
    render(<Host />);
    expect(el.tabIndex).toBe(0);
    expect(el.getAttribute('aria-label')).toBe('Bảng cuộn được, dùng phím mũi tên để cuộn');
  });

  it('khungKhongTran_khongThemDiemDungTab', () => {
    const el = addWrap('<div class="table-wrap"><table></table></div>', 301, 300);
    render(<Host />);
    expect(el.hasAttribute('tabindex')).toBe(false);
    expect(el.hasAttribute('role')).toBe(false);
    expect(el.hasAttribute('aria-label')).toBe(false);
    expect(el.dataset.scrollRegion).toBeUndefined();
  });

  it('khungDaCoTabindex_khongBiGhiDe', () => {
    const el = addWrap('<div class="table-wrap" tabindex="-1"><table></table></div>', 800, 300);
    render(<Host />);
    expect(el.getAttribute('tabindex')).toBe('-1');
    expect(el.hasAttribute('role')).toBe(false);
    expect(el.dataset.scrollRegion).toBeUndefined();
  });

  it('khungDaCoRoleVaNhan_giuNguyenKhiTran', () => {
    const el = addWrap('<div class="table-wrap" role="group" aria-label="Bảng riêng"><table><caption>X</caption></table></div>', 800, 300);
    render(<Host />);
    expect(el.tabIndex).toBe(0);
    expect(el.getAttribute('role')).toBe('group');
    expect(el.getAttribute('aria-label')).toBe('Bảng riêng');
  });

  it('khungThemSau_duocGanQuaMutationObserverVaRaf', async () => {
    render(<Host />);
    const el = addWrap('<div class="table-wrap"><table></table></div>', 800, 300);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(el.getAttribute('tabindex')).toBe('0');
    expect(observers[0].targets.has(el)).toBe(true);
  });

  it('khungHetTranSauResize_goThuocTinhDaTuThem', () => {
    const el = addWrap('<div class="table-wrap"><table></table></div>', 800, 300);
    render(<Host />);
    expect(el.tabIndex).toBe(0);
    size(el, 300, 300);
    observers[0].fire(el);
    expect(el.hasAttribute('tabindex')).toBe(false);
    expect(el.hasAttribute('role')).toBe(false);
    expect(el.hasAttribute('aria-label')).toBe(false);
    expect(el.dataset.scrollRegion).toBeUndefined();
  });

  it('khungTranSauResize_duocGanThem', () => {
    const el = addWrap('<div class="table-wrap"><table></table></div>', 300, 300);
    render(<Host />);
    expect(el.hasAttribute('tabindex')).toBe(false);
    size(el, 900, 300);
    observers[0].fire(el);
    expect(el.tabIndex).toBe(0);
  });

  it('khungQuetLai_khongObserveHaiLan', async () => {
    const el = addWrap('<div class="table-wrap"><table></table></div>', 800, 300);
    render(<Host />);
    const spy = vi.spyOn(observers[0], 'observe');
    document.body.appendChild(document.createElement('span'));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(spy).not.toHaveBeenCalledWith(el);
  });

  it('unmount_ngatObserverVaKhongQuetNua', async () => {
    const { unmount } = render(<Host />);
    unmount();
    expect(observers[0].disconnected).toBe(true);
    const el = addWrap('<div class="table-wrap"><table></table></div>', 800, 300);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(el.hasAttribute('tabindex')).toBe(false);
  });

  it('selectorTuyChon_chiGanPhanTuKhop', () => {
    function Custom() { useScrollableRegions('.scroll-box'); return null; }
    const a = addWrap('<div class="scroll-box"></div>', 800, 300);
    const b = addWrap('<div class="table-wrap"></div>', 800, 300);
    render(<Custom />);
    expect(a.tabIndex).toBe(0);
    expect(b.hasAttribute('tabindex')).toBe(false);
  });
});
