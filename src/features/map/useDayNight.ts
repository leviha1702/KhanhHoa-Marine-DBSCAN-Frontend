import { useEffect, useState } from 'react';

/**
 * N14: bản đồ sáng ban ngày, tối ban đêm theo giờ trên máy người xem (ngày: 06:00 đến trước 18:00).
 * Người xem chọn được Tự động / Sáng / Tối; lựa chọn nhớ trong localStorage và đồng bộ mọi bản đồ đang mở.
 */
export type MapTheme = 'day' | 'night';
export type MapThemeMode = 'auto' | MapTheme;
export const DAY_START_HOUR = 6;
export const NIGHT_START_HOUR = 18;
export const MAP_THEME_KEY = 'khdb:v1:map_theme';

export function themeAt(d: Date): MapTheme {
  const h = d.getHours();
  return h >= DAY_START_HOUR && h < NIGHT_START_HOUR ? 'day' : 'night';
}

export function readMapThemeMode(): MapThemeMode {
  try {
    const v = window.localStorage.getItem(MAP_THEME_KEY);
    return v === 'day' || v === 'night' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

const listeners = new Set<() => void>();

export function setMapThemeMode(mode: MapThemeMode) {
  try {
    if (mode === 'auto') window.localStorage.removeItem(MAP_THEME_KEY);
    else window.localStorage.setItem(MAP_THEME_KEY, mode);
  } catch { /* chế độ riêng tư chặn localStorage: vẫn đổi trong phiên này */ }
  current = mode;
  listeners.forEach((f) => f());
}

let current: MapThemeMode | null = null;

export function useMapTheme(): { mode: MapThemeMode; theme: MapTheme; setMode: (m: MapThemeMode) => void } {
  const [mode, setModeState] = useState<MapThemeMode>(() => (current ??= readMapThemeMode()));
  const [auto, setAuto] = useState<MapTheme>(() => themeAt(new Date()));
  useEffect(() => {
    const sync = () => setModeState(current ?? readMapThemeMode());
    listeners.add(sync);
    // Kiểm lại mỗi phút để chế độ tự động đổi khi qua 06:00 hoặc 18:00 mà trang vẫn mở.
    const id = window.setInterval(() => setAuto(themeAt(new Date())), 60_000);
    return () => { listeners.delete(sync); window.clearInterval(id); };
  }, []);
  return { mode, theme: mode === 'auto' ? auto : mode, setMode: setMapThemeMode };
}
