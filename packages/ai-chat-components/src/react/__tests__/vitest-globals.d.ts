/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Vitest runs with `globals: true`. This gives editors the global `describe`,
// `it`, `expect`, and `vi` types. The build's tsconfig excludes `__tests__`.
/// <reference types="vitest/globals" />

// Served by the `caic-interop-resolutions` plugin in `vitest.config.ts`.
declare module 'virtual:caic-interop-resolutions' {
  const resolutions: Record<string, string | undefined>;
  export default resolutions;
}
