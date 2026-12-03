import { defineConfig, devices } from '@playwright/test';

// E2E runs against a production build (service worker included) served by `vite preview`.
// VITE_E2E exposes the small window.__ft test hook; it is off in normal builds.
// tests/e2e/dev_pages.spec.ts uses a second server: the Vite dev server with the dev-only test pages.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 300_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/',
    viewport: { width: 1180, height: 820 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node tools/build_assets.mjs --index-only && npx vite build --mode e2e && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173/',
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      env: { VITE_E2E: '1' },
    },
    {
      // Dev server for the dev-only test pages (dev/*.html): they are never in the production build.
      command: 'npx vite --port 5174 --strictPort',
      url: 'http://localhost:5174/dev/input.html',
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: { FT_NO_HMR: '1' },
    },
  ],
  projects: [
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1180, height: 820 } } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 } } },
  ],
});
