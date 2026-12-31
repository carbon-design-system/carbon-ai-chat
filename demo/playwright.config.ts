/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { defineConfig, devices } from '@playwright/test';

import type { DemoModeOptions } from './tests/fixtures';

// send-response's "resolves the mode" cases test the demo's own URL parsing,
// not the chat, so a second browser or send mode adds nothing. They run in the
// `chromium` project only.
const demoModeOnly = /resolves the mode for /;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// Each checkout gets its own port in 3100-3999, so suites in two worktrees
// never share a server, and none collides with the dev server on 3001. Every
// Playwright process derives the same port from the same path. `PORT` wins.
const checkoutPort =
  3100 +
  (createHash('sha256').update(__dirname).digest().readUInt32BE(0) % 900);
const port = Number(process.env.PORT) || checkoutPort;

export default defineConfig<DemoModeOptions>({
  testDir: './tests',
  // Set timeout for each test (including beforeEach/afterEach hooks)
  timeout: 60 * 1000, // 60 seconds per test
  workers: process.env.CI ? 2 : undefined,
  // Most "flakes" we see in CI are timing-sensitive races under parallel CPU
  // contention (chromium + firefox sharing the dev server). One automatic
  // retry lets them self-heal while still surfacing genuine failures —
  // anything that fails twice in a row is a real bug, not a race. Local
  // runs get 0 retries so devs see flakes immediately.
  retries: process.env.CI ? 1 : 0,
  // Serve production build. Vite's `@vite/client` injects inline <style>
  // to trip CSP tests (`style-src 'self'`). A reused server must serve this
  // checkout's `dist/`; global setup checks that before any test runs.
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    port,
    timeout: 120 * 1000, // wait up to 2m for the server
    reuseExistingServer: !process.env.CI,
  },
  globalSetup: resolve(__dirname, './tests/setup.ts'),
  use: {
    baseURL: `http://localhost:${port}`,
    headless: true,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /inline-markdown-selection\.spec\.ts$/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      testIgnore: /inline-markdown-selection\.spec\.ts$/,
      grepInvert: demoModeOnly,
      use: { ...devices['Desktop Firefox'] },
    },
    // Reruns the suite with `?useUpsertMessage`, so the demo sends through
    // upsertMessage instead of addMessage / addMessageChunk. The host
    // compatibility spec calls addMessage itself on its own page, so a second
    // run would prove nothing. Selection checks are send-mode independent.
    {
      name: 'chromium-upsert-message',
      use: { ...devices['Desktop Chrome'], useUpsertMessage: true },
      grepInvert: demoModeOnly,
      testIgnore: [
        /react-host-compatibility\.spec\.ts$/,
        /inline-markdown-selection\.spec\.ts$/,
      ],
    },
    // Native clipboard checks share the system clipboard, so browser projects
    // run in order even when the rest of the suite uses multiple workers.
    {
      name: 'chromium-selection',
      testMatch: 'inline-markdown-selection.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox-selection',
      testMatch: 'inline-markdown-selection.spec.ts',
      dependencies: ['chromium-selection'],
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit-selection',
      testMatch: 'inline-markdown-selection.spec.ts',
      dependencies: ['firefox-selection'],
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
