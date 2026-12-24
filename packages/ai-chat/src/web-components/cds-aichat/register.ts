/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';
import ChatElement from './cds-aichat.js';
import ChatCustomElement from '../cds-aichat-custom-element/cds-aichat-custom-element.js';
import '../cds-aichat-container/register.js';

defineCustomElement(ChatElement);
// The deprecated tag, so markup that still uses it upgrades. Its 1.x class
// registers it, as in 1.x, so `customElements.get` returns the class the 1.x
// modules export, and its `is` follows the prefix.
defineCustomElement(ChatCustomElement);

export { ChatElement };
export default ChatElement;
