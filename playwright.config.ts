import { defineConfig, devices } from '@playwright/test';

// E2E chạy trên môi trường Dev đang bật (docker compose ở repo INfra): giao diện http://localhost:8888.
// Mật khẩu tài khoản thử đọc từ .env của repo Backend (SEED_*_PASSWORD) trong tests/e2e/helpers.ts, không ghi vào mã.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-report.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8888',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'vi-VN',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /@cross/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@cross/ },
    { name: 'mobile-safari', use: { ...devices['iPhone 13'] }, grep: /@mobile/ },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
});
