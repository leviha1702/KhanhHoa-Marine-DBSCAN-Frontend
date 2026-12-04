const PATHS: Record<string, string> = {
  map: 'M2 4l4-1.5 4 1.5 4-1.5v10L10 14 6 12.5 2 14z M6 2.5v10 M10 4v10',
  layers: 'M8 2l6 3-6 3-6-3z M2 8l6 3 6-3 M2 11l6 3 6-3',
  compare: 'M3 2h4v12H3z M9 2h4v12H9z',
  chart: 'M2 14h12 M4 11V7 M7 11V4 M10 11V8 M13 11V5',
  play: 'M5 3l8 5-8 5z',
  pause: 'M5 3h2v10H5z M9 3h2v10H9z',
  search: 'M7 12A5 5 0 107 2a5 5 0 000 10z M11 11l3.5 3.5',
  bell: 'M4 11V7a4 4 0 018 0v4l1.5 2h-11z M6.5 14.5a1.5 1.5 0 003 0',
  user: 'M8 8a3 3 0 100-6 3 3 0 000 6z M2.5 14.5a5.5 5.5 0 0111 0',
  logout: 'M6 2H3v12h3 M10 5l3 3-3 3 M13 8H6',
  close: 'M3 3l10 10 M13 3L3 13',
  menu: 'M2 4h12 M2 8h12 M2 12h12',
  chevronLeft: 'M10 3L5 8l5 5',
  chevronRight: 'M6 3l5 5-5 5',
  chevronDown: 'M3 6l5 5 5-5',
  plus: 'M8 2v12 M2 8h12',
  download: 'M8 2v8 M4.5 6.5L8 10l3.5-3.5 M3 13h10',
  upload: 'M8 11V3 M4.5 6.5L8 3l3.5 3.5 M3 13h10',
  trash: 'M3 4h10 M6 4V2.5h4V4 M4.5 4l.7 9.5h5.6l.7-9.5',
  edit: 'M10.5 2.5l3 3L6 13H3v-3z',
  refresh: 'M13 8a5 5 0 11-1.5-3.5 M13 2v3h-3',
  check: 'M3 8.5l3 3 7-7',
  alert: 'M8 2l6.5 11.5h-13z M8 6.5v3.5 M8 11.8v.4',
  info: 'M8 14.5A6.5 6.5 0 108 1.5a6.5 6.5 0 000 13z M8 7v4.5 M8 4.8v.4',
  message: 'M2 3h12v8H6l-3 3v-3H2z',
  database: 'M8 2c3.3 0 5.5 1 5.5 2S11.3 6 8 6 2.5 5 2.5 4 4.7 2 8 2z M2.5 4v8c0 1 2.2 2 5.5 2s5.5-1 5.5-2V4 M2.5 8c0 1 2.2 2 5.5 2s5.5-1 5.5-2',
  network: 'M4 4a1.5 1.5 0 100-.01z M12 4a1.5 1.5 0 100-.01z M8 12a1.5 1.5 0 100-.01z M5.3 4h5.4 M4.7 5.3L7.3 10.7 M11.3 5.3L8.7 10.7',
  run: 'M2 8h3l2-5 2 10 2-5h3',
  batch: 'M3 3h10v3H3z M3 7.5h10v3H3z M3 12h10v2H3z',
  template: 'M3 2h10v12H3z M5.5 5h5 M5.5 8h5 M5.5 11h3',
  shield: 'M8 1.5l5.5 2v4.5c0 3.3-2.4 5.6-5.5 6.5-3.1-.9-5.5-3.2-5.5-6.5V3.5z',
  users: 'M6 7.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M1.5 14a4.5 4.5 0 019 0 M11 7a2 2 0 100-4 M12 9.5a3.5 3.5 0 012.5 3.5',
  log: 'M3 2h10v12H3z M5.5 5h5 M5.5 8h5 M5.5 11h5',
  publish: 'M8 2v8 M4.5 5.5L8 2l3.5 3.5 M3 10v4h10v-4',
  report: 'M4 2h6l3 3v9H4z M10 2v3h3 M6 9h5 M6 11.5h5',
  wave: 'M1.5 9c2-2 3.5-2 5.5 0s3.5 2 5.5 0 1.5-1 2-.5',
  arrows: 'M2 8h12 M10 4.5L14 8l-4 3.5',
  stability: 'M2 12l3-4 3 2 3-5 3 3',
  external: 'M9 2h5v5 M14 2L7 9 M12 9.5V14H2V4h4.5',
};

export function Icon({ name, size = 16, label }: { name: keyof typeof PATHS | string; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label} focusable="false">
      <path d={PATHS[name] ?? PATHS.info} />
    </svg>
  );
}
