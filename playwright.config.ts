import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.e2e.ts',
  timeout: 60000,
  workers: 1,
  expect: { timeout: 12000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4317',
    viewport: { width: 1440, height: 940 },
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ['--enable-unsafe-swiftshader'],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    stderr: 'ignore',
    command: 'python -m http.server 4317 --directory dist/cosmos/browser --bind 127.0.0.1',
    url: 'http://127.0.0.1:4317',
    timeout: 20000,
  },
});
