/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The 1.x entry for the chat element. It loads the `cds-aichat` entry, which
 * registers `cds-aichat` and this folder's tag, `cds-aichat-custom-element`,
 * as an alias. Its default export is the class registered under the old tag.
 *
 * @deprecated Import `@carbon/ai-chat/es/web-components/cds-aichat/index.js`.
 * @module
 */

import { installReactDomRenderer } from '../shared/react-dom-renderer.js';
import '../cds-aichat/index.js';

// Rollup can resolve the re-exports below to their source modules and drop
// the `cds-aichat` entry's own renderer install, which leaves the chat blank.
// Installing here too keeps this entry whole; a second install does nothing.
installReactDomRenderer();

export * from '../cds-aichat/index.js';
// The 1.x class, which the entry registers under this folder's tag.
export { default } from './cds-aichat-custom-element.js';
