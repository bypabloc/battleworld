import { defineConfig } from '@playwright/test';

// CHROMIUM_PATH reuses an installed browser; otherwise run: npx playwright install chromium
export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.ts', timeout: 60_000, workers: 2,
  use: { baseURL: 'http://localhost:4173', locale: 'es-419', viewport: { width: 1440, height: 900 }, launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } },
  webServer: { command: 'npm run preview', port: 4173, reuseExistingServer: true },
});
