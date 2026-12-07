import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

const PAPER = '#efe4cc';

/**
 * Files whose name already carries a content hash (Vite's `name-AbCd1234.ext` for scripts, styles and
 * fonts). Only these may skip the precache revision. Pictures (`assets/<id>.webp`), icons, the page and
 * the manifest keep a content revision, so a changed picture reaches an installed iPad (review 05-F1).
 * tools/check_build.mjs fails the build if any un-hashed URL ends up with `revision: null`.
 */
const HASHED_URL = /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|css|woff2)$/;

export default defineConfig({
  // Relative paths so the build works from any static host or sub-folder.
  base: './',
  plugins: [
    preact(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/offline',
      filename: 'sw.ts',
      // src/offline/index.ts registers the worker itself.
      injectRegister: false,
      registerType: 'prompt',
      devOptions: { enabled: false },
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Texas: Fractured Time',
        short_name: 'Fractured Time',
        description: 'An illustrated Texas history adventure with science puzzles.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'landscape',
        background_color: PAPER,
        theme_color: PAPER,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
        ],
      },
      injectManifest: {
        rollupFormat: 'iife',
        // woff2 only: every browser that can install this app reads woff2, so the .woff
        // fallbacks Vite also emits are never requested and are left out of the download.
        globPatterns: ['**/*.{js,css,html,woff2,webmanifest}', 'icons/*.png', 'assets/**/*.{webp,png,json}', 'guide/*.{webp,pdf}'],
        globIgnores: ['dev/**'],
        dontCacheBustURLsMatching: HASHED_URL,
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  build: { target: 'es2022' },
  // The e2e dev server (playwright.config.ts) turns live reload off, so edits made while the tests run
  // cannot reload a test page under them.
  server: process.env.FT_NO_HMR ? { hmr: false, watch: null } : undefined,
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/narrative/**/*.test.ts'],
    environment: 'node',
  },
});
