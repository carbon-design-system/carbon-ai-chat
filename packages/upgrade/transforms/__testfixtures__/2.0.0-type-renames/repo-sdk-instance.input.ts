/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EventHandlers } from './EventHandlers';

/**
 * The shared instance. See {@link ChatSDKInstance.messaging}.
 */
export interface ChatSDKInstance extends EventHandlers {
  messaging: unknown;
}

export type ChatSDKEventType = 'send' | 'receive';

export type ChatSDKHandlers = Array<{ type: ChatSDKEventType }>;
