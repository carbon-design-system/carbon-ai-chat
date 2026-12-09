/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatUIInstance } from '@carbon/ai-chat/server';
import { PageObjectID } from '@carbon/ai-chat/es/aiChatEntry.js';
import { PageObjectId as ComponentIds } from '@carbon/ai-chat-components/es/testing/PageObjectId.js';
import type { PublicConfig } from '@carbon/ai-chat-upgrade';

export type Uses = [ChatUIInstance, PublicConfig];
export const ids = [PageObjectID.MAIN_PANEL, ComponentIds];
