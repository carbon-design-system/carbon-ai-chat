/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import type { ChatSDKInstance } from '../../aiChatEntry';
import { PageObjectId } from '../../testing/PageObjectId';
import type { InputState } from '../../types/state/InputState';
import type { PromptLineConfig } from '../../types/config/InputConfig';
import type { ChatSDKHandlers } from '../../sdk/index.js';
import type { PublicConfig } from './localTypes';
import { PageObjectId as BasePageObjectId } from '@carbon/ai-chat-components/es/testing/PageObjectId.js';

export interface Services {
  ui: ChatInstance;
  shared: ChatSDKInstance;
  input: InputState;
  promptLine: PromptLineConfig;
  handlers: ChatSDKHandlers;
  config: PublicConfig;
}

export const ids = [PageObjectId.MAIN_PANEL, BasePageObjectId];
