/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The 1.x module for the chat element's class, which registers nothing.
 *
 * @deprecated Import `@carbon/ai-chat/es/web-components/cds-aichat/cds-aichat.js`.
 * 2.x keeps this module working.
 * @module
 */

import { ChatElement } from '../cds-aichat/cds-aichat.js';

/**
 * The chat element's class under its 1.x name.
 *
 * @deprecated Use `ChatElement`, the default export of
 * `@carbon/ai-chat/es/web-components/cds-aichat/cds-aichat.js`.
 */
const ChatCustomElement = ChatElement;
/** @deprecated Use `ChatElement`. */
type ChatCustomElement = ChatElement;

export type {
  CdsAiChatAttributes,
  CdsAiChatCustomElementAttributes,
} from '../cds-aichat/types.js';
export { ChatCustomElement };
export default ChatElement;
