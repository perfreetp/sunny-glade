/**
 * 浏览器端到端验证:Paper.js 渲染、拖边约束、参照层、甲方视图、导出
 * 运行:npx playwright test tests/e2e.spec.js --config=tests/playwright.config.js
 */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1440, height: 900 }
  },
  reporter: [['list']]
});
