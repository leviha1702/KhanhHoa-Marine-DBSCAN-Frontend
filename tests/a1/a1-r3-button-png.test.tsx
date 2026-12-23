import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// A1 vòng 3 · BUG-R2-05 (Button đang gửi: aria-disabled, giữ focus, không gọi onClick), BUG-R2-23 (PngButton báo khi chưa có hình).
const download = vi.hoisted(() => vi.fn());
vi.mock('../../src/utils/download', () => ({ downloadDataUrl: download }));
const { Button } = await import('../../src/components/Button');
const { PngButton } = await import('../../src/components/PngButton');

beforeEach(() => download.mockReset());
afterEach(() => vi.useRealTimers());

it('button_dangGui_ariaDisabled_khongDisabled_khongGoiOnClick_giuFocus', () => {
  const onClick = vi.fn();
  const { rerender } = render(<Button onClick={onClick} loading>Lưu</Button>);
  const b = screen.getByRole('button', { name: 'Lưu' });
  b.focus();
  expect(b).not.toBeDisabled();
  expect(b).toHaveAttribute('aria-disabled', 'true');
  expect(b).toHaveAttribute('aria-busy', 'true');
  fireEvent.click(b);
  expect(onClick).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(b);
  rerender(<Button onClick={onClick}>Lưu</Button>);
  expect(b).not.toHaveAttribute('aria-disabled');
  fireEvent.click(b);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('button_submitDangGui_khongGuiForm', () => {
  const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
  render(<form onSubmit={onSubmit}><Button type="submit" loading>Gửi</Button></form>);
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
  expect(onSubmit).not.toHaveBeenCalled();
});

it('button_disabledVaLoading_vanDisabled_khongAriaDisabled', () => {
  render(<Button disabled loading>Lưu</Button>);
  const b = screen.getByRole('button', { name: 'Lưu' });
  expect(b).toBeDisabled();
  expect(b).not.toHaveAttribute('aria-disabled');
});

it('png_chuaCoCanvas_baoTrangThai_roiTuAn', () => {
  vi.useFakeTimers();
  const ref = createRef<HTMLDivElement>();
  render(<><div ref={ref} /><PngButton target={ref} filename="ban-do" /></>);
  fireEvent.click(screen.getByRole('button', { name: 'Tải PNG' }));
  expect(screen.getByRole('status')).toHaveTextContent('Hình chưa vẽ xong');
  expect(download).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(4100); });
  expect(screen.getByRole('status')).toHaveTextContent('');
});

it('png_coCanvas_taiVeDungTen_xoaThongBao', () => {
  const ctx = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA==');
  const ref = createRef<HTMLDivElement>();
  render(<><div ref={ref} /><PngButton target={ref} filename="ban-do" background="#000" /></>);
  fireEvent.click(screen.getByRole('button', { name: 'Tải PNG' }));
  expect(screen.getByRole('status')).toHaveTextContent('Hình chưa vẽ xong');
  const c = document.createElement('canvas');
  c.width = 100; c.height = 50;
  ref.current!.appendChild(c);
  fireEvent.click(screen.getByRole('button', { name: 'Tải PNG' }));
  expect(download).toHaveBeenCalledWith('ban-do.png', 'data:image/png;base64,AA==');
  expect(ctx.fillStyle).toBe('#000');
  expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status')).toHaveTextContent('');
});

it('png_canvasRong_vanBaoChuaVe', () => {
  const ref = createRef<HTMLDivElement>();
  render(<><div ref={ref} /><PngButton target={ref} filename="x.png" /></>);
  const c = document.createElement('canvas');
  c.width = 0;
  ref.current!.appendChild(c);
  fireEvent.click(screen.getByRole('button', { name: 'Tải PNG' }));
  expect(screen.getByRole('status')).toHaveTextContent('Hình chưa vẽ xong');
  expect(download).not.toHaveBeenCalled();
});
