import { defineConfig } from '@playwright/test';

// CHROMIUM_PATH reuses an installed browser; otherwise run: npx playwright install chromium
// PORT moves the preview server off 4173, so that tests never reuse another server on that port.
const port = Number(process.env.PORT) || 4173;
export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.ts', timeout: 60_000, workers: 2,
  use: { baseURL: `http://localhost:${port}`, locale: 'es-419', viewport: { width: 1440, height: 900 }, launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } },
  webServer: { command: process.env.PORT ? `npx vite preview --port ${port}` : 'npm run preview', port, reuseExistingServer: true },
});
