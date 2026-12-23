import { useEffect, useState, type RefObject } from 'react';
import { downloadDataUrl } from '../utils/download';
import { Button } from './Button';

/**
 * F5.5 xuất PNG: ghép mọi canvas trong khung (biểu đồ Chart.js, các lớp ô lưới/vector/mạng lưới của Leaflet) theo đúng vị trí
 * trên màn hình, cắt theo phần đang nhìn thấy, vẽ lên nền đặc rồi tải về. Nền bản đồ OSM không có trong ảnh (lớp tile là ảnh riêng).
 */
export function PngButton({ target, filename, background = '#ffffff', label = 'Tải PNG' }: { target: RefObject<HTMLElement | null>; filename: string; background?: string; label?: string }) {
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 4000);
    return () => clearTimeout(t);
  }, [note]);
  const save = () => {
    const box = target.current;
    const canvases = Array.from(box?.querySelectorAll('canvas') ?? []).filter((c) => c.width && c.height);
    // BUG-R2-23: chưa có hình để xuất thì báo, không im lặng
    if (!box || !canvases.length) { setNote('Hình chưa vẽ xong, thử lại sau giây lát.'); return; }
    setNote('');
    const outer = box.getBoundingClientRect();
    const rects = canvases.map((c) => c.getBoundingClientRect());
    const left = Math.max(outer.left, Math.min(...rects.map((r) => r.left)));
    const top = Math.max(outer.top, Math.min(...rects.map((r) => r.top)));
    const right = Math.min(outer.right, Math.max(...rects.map((r) => r.right)));
    const bottom = Math.min(outer.bottom, Math.max(...rects.map((r) => r.bottom)));
    const scale = Math.max(...canvases.map((c, i) => c.width / (rects[i].width || c.width)));
    const out = document.createElement('canvas');
    out.width = Math.round((right - left) * scale);
    out.height = Math.round((bottom - top) * scale);
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, out.width, out.height);
    canvases.forEach((c, i) => {
      const r = rects[i];
      ctx.drawImage(c, (r.left - left) * scale, (r.top - top) * scale, r.width * scale, r.height * scale);
    });
    downloadDataUrl(filename.endsWith('.png') ? filename : `${filename}.png`, out.toDataURL('image/png'));
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Button variant="ghost" compact icon="download" onClick={save}>{label}</Button>
      <span role="status" className="text-small"
        style={note ? { background: 'var(--color-surface)', color: 'var(--color-text)', padding: '2px 6px', borderRadius: 4 } : undefined}>{note}</span>
    </span>
  );
}
