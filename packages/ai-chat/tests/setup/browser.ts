/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// Setup for the ai-chat browser project. A real browser has the layout,
// focus, slotting, observers and media queries that `index.ts` stubs for
// happy-dom, so none of those shims run here.

import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/dom';

// The 1 s waitFor default gives up early on slow CI runners. Keep this below
// Vitest's 10 s testTimeout so a stuck wait fails with its own message.
configure({ asyncUtilTimeout: 5000 });

// Set to true to enable console output during tests for debugging
const ENABLE_CONSOLE_LOGGING = false;

// Testing Library's waitFor advances fake timers while it polls only when it
// finds a `jest` global. Give it that one method, as `index.ts` does.
(globalThis as any).jest = {
  advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
};

// Mute the console as `index.ts` does, so a spec reads the same mocks in
// every project.
if (!ENABLE_CONSOLE_LOGGING) {
  const consoleMethods = ['log', 'warn', 'error', 'info', 'debug'] as const;
  consoleMethods.forEach((method) => {
    console[method] = vi.fn();
  });
}

// Every test file runs in a new iframe, but all of them share one origin and
// one tab, so `sessionStorage` and `localStorage` outlive the file that wrote
// them. A chat saves its view there and the next file's chat restores it: a
// file that ends with its chat closed opens the next file's chat closed.
// Start each file with both empty.
window.sessionStorage.clear();
window.localStorage.clear();
