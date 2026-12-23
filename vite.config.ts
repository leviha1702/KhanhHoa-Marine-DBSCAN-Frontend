import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: /api và /sanctum chuyển tiếp tới Nginx của backend để trình duyệt thấy cùng origin (cookie Sanctum, CSRF).
// Chạy trong docker compose (repo INfra): VITE_HOST=0.0.0.0, VITE_PROXY_TARGET=http://nginx:80.
// loadEnv đọc cả biến môi trường của tiến trình (compose) lẫn tệp .env*.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const host = env.VITE_HOST || 'localhost';
  const target = env.VITE_PROXY_TARGET || 'http://localhost:8080';
  const proxy = {
    '/api': { target, changeOrigin: false, xfwd: true },
    '/sanctum': { target, changeOrigin: false, xfwd: true },
  };
  // BUG-R2-06: ô nền bản đồ là phần tử LCP ở trang bản đồ; mở sẵn kết nối tới máy chủ tile (cùng mặc định với src/features/map/tiles.ts).
  const tileUrl =
    env.VITE_TILE_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const tileOrigin = /^https?:\/\//.test(tileUrl) ? new URL(tileUrl.replace(/[{}]/g, '')).origin : null;
  const preconnectTiles = {
    name: 'khdb-preconnect-tiles',
    transformIndexHtml: () => (tileOrigin ? [{ tag: 'link', attrs: { rel: 'preconnect', href: tileOrigin }, injectTo: 'head' as const }] : []),
  };
  return {
    plugins: [react(), preconnectTiles],
    server: { port: 8888, strictPort: true, host, proxy },
    preview: { port: 8888, strictPort: true, host, proxy },
    // BUG-R1-08: không gom leaflet/chart.js bằng manualChunks: cách đó kéo cả mã dùng chung vào hai chunk này nên trang nào cũng
    // tải trước ~350 KB và CSS bản đồ chặn hiển thị. Để Vite tự tách theo trang lazy: chỉ trang có bản đồ/biểu đồ mới tải chúng.
    build: {},
  };
});
