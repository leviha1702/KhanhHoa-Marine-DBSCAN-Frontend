import { useEffect } from 'react';

/**
 * BUG-R1-07 (WCAG 2.1.1): khung bảng `.table-wrap` cuộn ngang (màn hẹp) phải nhận được focus bàn phím để cuộn bằng phím mũi tên.
 * Chỉ khung thật sự tràn mới được thêm tabindex/role/nhãn, khung không tràn không thêm điểm dừng Tab thừa.
 */
/** Thẻ có vai trò ARIA riêng, không gắn role=region. */
const NATIVE_ROLE = new Set(['UL', 'OL', 'TABLE']);

export function useScrollableRegions(selector = '.table-wrap') {
  useEffect(() => {
    const mark = (el: HTMLElement) => {
      const scrolls = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      if (scrolls && !el.hasAttribute('tabindex')) {
        // Ghi lại đúng thuộc tính hook tự thêm, để khi hết tràn chỉ gỡ những thuộc tính đó (BUG-R2-20).
        const added = ['tabindex'];
        el.tabIndex = 0;
        // BUG-R2-04: <ul>/<ol>/<table> giữ vai trò gốc (đổi thành region làm hỏng cấu trúc danh sách, axe `listitem`).
        if (!el.getAttribute('role') && !NATIVE_ROLE.has(el.tagName)) { el.setAttribute('role', 'region'); added.push('role'); }
        if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
          const caption = el.querySelector('caption')?.textContent?.trim();
          el.setAttribute('aria-label', caption || 'Bảng cuộn được, dùng phím mũi tên để cuộn');
          added.push('aria-label');
        }
        el.dataset.scrollRegion = 'auto';
        el.dataset.scrollAdded = added.join(' ');
      } else if (!scrolls && el.dataset.scrollRegion === 'auto') {
        (el.dataset.scrollAdded ?? '').split(' ').filter(Boolean).forEach((a) => el.removeAttribute(a));
        delete el.dataset.scrollRegion;
        delete el.dataset.scrollAdded;
      }
    };
    const resize = new ResizeObserver((entries) => entries.forEach((e) => mark(e.target as HTMLElement)));
    const watched = new WeakSet<Element>();
    const scan = () => document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      if (!watched.has(el)) { watched.add(el); resize.observe(el); }
      mark(el);
    });
    let frame = 0;
    const mutation = new MutationObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(scan); });
    mutation.observe(document.body, { childList: true, subtree: true });
    scan();
    return () => { mutation.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); };
  }, [selector]);
}
