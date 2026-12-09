/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatUIInstance, ChatUIConfig } from '@carbon/ai-chat';

export function cast(value: unknown) {
  return <ChatUIInstance>value;
}

export type Config = ChatUIConfig;
