/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatUIInstance } from '../../types/instance/ChatInstance.js';
import type { ChatInstance } from '../../aiChatEntry';
import { PageObjectID } from '../../testing/PageObjectId';
import type { InputSlice } from '../../types/state/InputState';
import type { PromptLineConfig } from '../../types/config/InputConfig';
import type { EventBusSubscriptions } from '../../sdk/index.js';
import type { PublicConfig } from './localTypes';
import { PageObjectId as BasePageObjectId } from '@carbon/ai-chat-components/es/testing/PageObjectId.js';

export interface Services {
  ui: ChatUIInstance;
  shared: ChatInstance;
  input: InputSlice;
  promptLine: PromptLineConfig;
  handlers: EventBusSubscriptions;
  config: PublicConfig;
}

export const ids = [PageObjectID.MAIN_PANEL, BasePageObjectId];
