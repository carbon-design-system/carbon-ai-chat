/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EventBus } from './EventHandlers';

/**
 * The shared instance. See {@link ChatInstance.messaging}.
 */
export interface ChatInstance extends EventBus {
  messaging: unknown;
}

export type ChatEventType = 'send' | 'receive';

export type EventBusSubscriptions = Array<{ type: ChatEventType }>;
