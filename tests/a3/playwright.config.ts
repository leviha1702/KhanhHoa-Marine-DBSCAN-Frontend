import { defineConfig, devices } from '@playwright/test';

// A3 - cổng kiểm trình duyệt (vòng 1 kiểm thử 7 tầng) trên bản Prod-thử http://localhost:8090.
// Phiên đăng nhập lưu ở scratchpad (A3_STATE_DIR), không lưu trong repo.
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/a3',
  fullyParallel: true,
  workers: 3,
  retries: 0,
  timeout: 60_000,
  reporter: [['list'], ['json', { outputFile: '../../test-results/a3/a3-report.json' }]],
  use: {
    baseURL: 'http://localhost:8090',
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'gates', testMatch: /.*\.gate\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'] } },
  ],
});
