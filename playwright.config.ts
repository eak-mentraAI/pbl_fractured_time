import { defineConfig, devices } from '@playwright/test';

// E2E runs against a production build (service worker included) served by `vite preview`.
// VITE_E2E exposes the small window.__ft test hook; it is off in normal builds.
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
  webServer: {
    command: 'npx vite build --mode e2e && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { VITE_E2E: '1' },
  },
  projects: [
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1180, height: 820 } } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 } } },
  ],
});
