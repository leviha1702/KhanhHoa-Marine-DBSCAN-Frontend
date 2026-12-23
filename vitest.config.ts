import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Unit và component test (jsdom). E2E chạy riêng bằng Playwright: playwright.config.ts.
// VITE_USE_MOCK=false để kiểm hành vi ở chế độ API thật (STAGE_APIS, 501, homeFor).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/unit/setup.ts'],
    env: { VITE_USE_MOCK: 'false' },
    restoreMocks: true,
  },
});
