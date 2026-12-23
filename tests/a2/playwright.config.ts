import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';

// Cấu hình riêng agent A2: cùng project/baseURL với cấu hình gốc, chỉ đổi thư mục test và thư mục kết quả.
export default defineConfig({
  ...base,
  testDir: '.',
  outputDir: '../../test-results/a2/out',
  reporter: [['list'], ['json', { outputFile: '../../test-results/a2/a2-report.json' }]],
});
