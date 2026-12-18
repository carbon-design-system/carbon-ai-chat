/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// The build replaces this read with the package version, so the browser never
// sees a process global. Declare only what the module reads, so the published
// declarations need no Node types.
declare const process: { env: { VERSION: string } };

const VERSION: string = process.env.VERSION;

export { VERSION };
