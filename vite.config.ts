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
  return {
    plugins: [react()],
    server: { port: 8888, strictPort: true, host, proxy },
    preview: { port: 8888, strictPort: true, host, proxy },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/leaflet') || id.includes('react-leaflet')) return 'map';
            if (id.includes('node_modules/chart.js') || id.includes('react-chartjs-2')) return 'charts';
            return undefined;
          },
        },
      },
    },
  };
});
