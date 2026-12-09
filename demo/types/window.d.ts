/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatUIInstance, ChatUIConfig } from '@carbon/ai-chat';

declare global {
  interface Window {
    chatInstance?: ChatUIInstance;
    setChatConfig?: (config: Partial<ChatUIConfig>) => Promise<void>;
  }
}

export {};
