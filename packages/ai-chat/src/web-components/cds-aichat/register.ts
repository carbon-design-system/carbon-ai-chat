/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';
import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import ChatElement from './cds-aichat.js';
import '../cds-aichat-container/register.js';

defineCustomElement(ChatElement);
// The deprecated tag, so markup that still uses it upgrades. Built from the
// prefix, so a prefixed build registers `<prefix>-aichat-custom-element`.
defineCustomElement(ChatElement, { name: `${prefix}-aichat-custom-element` });

export { ChatElement };
export default ChatElement;
