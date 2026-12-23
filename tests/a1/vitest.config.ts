import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Cấu hình riêng của agent A1 (kiểm thử 7 tầng, vòng 1): chỉ chạy tests/a1, dùng chung setup của tests/unit.
export default defineConfig({
  plugins: [react()],
  root: new URL('../..', import.meta.url).pathname,
  test: {
    environment: 'jsdom',
    include: ['tests/a1/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/unit/setup.ts'],
    env: { VITE_USE_MOCK: 'false' },
    restoreMocks: true,
  },
});
