/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { installReactDomRenderer } from '../shared/react-dom-renderer.js';
import '../cds-aichat-container/index.js';

export { default as __cds_aichat_container_register } from '../cds-aichat-container/index.js';

installReactDomRenderer();

// Registers `cds-aichat` and its deprecated alias, `cds-aichat-custom-element`.
export { default } from './register.js';
export type {
  CdsAiChatAttributes,
  CdsAiChatCustomElementAttributes,
} from './types.js';
// Types reachable through this path, as through the root entry.
export type * from '../../aiChatEntry.js';
