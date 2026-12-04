import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 8888, strictPort: true, host: 'localhost' },
  preview: { port: 8888, strictPort: true, host: 'localhost' },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/leaflet') || id.includes('react-leaflet')) return 'map';
          if (id.includes('node_modules/chart.js') || id.includes('react-chartjs-2')) return 'charts';
          return undefined;
        },
      },
    },
  },
});
