/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { Chat } from './Chat.js';
import type { ChatProps } from '../types/component/ChatContainer.js';

/**
 * The 1.x name of {@link Chat}. It renders the same `cds-aichat` element, with
 * no wrapper `div`.
 *
 * @deprecated Use {@link Chat}. 2.x keeps this name working.
 * @category React
 */
const ChatCustomElement = Chat;

/**
 * The 1.x name of {@link ChatProps}.
 *
 * @deprecated Use {@link ChatProps}. 2.x keeps this name working.
 * @category React
 */
type ChatCustomElementProps = ChatProps;

export { ChatCustomElement, type ChatCustomElementProps };
