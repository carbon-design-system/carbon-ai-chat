/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. A host passes only the saved fields
 * it wants to set; config and the chat's defaults fill the rest.
 */

import type { ChatSDKPersistedStateConfig } from '../../../src/sdk/index';
import type {
  PersistableState,
  PersistedHumanAgentState,
  PersistedState,
  PublicChatState,
  PublicConfig,
} from '../../../src/aiChatEntry';
// @ts-expect-error The chat saves no session of its own, so there's nothing for this to read.
import { readCarbonChatSession } from '../../../src/aiChatEntry';

export const partialInitialState: PublicConfig = {
  persistedState: { initialState: { hasSentNonWelcomeMessage: true } },
};

export const emptyInitialState: PublicConfig = {
  openChatByDefault: true,
  persistedState: { initialState: {} },
};

export const savedValueRoundTrips = (
  saved: PersistableState
): PublicConfig => ({
  persistedState: { initialState: saved },
});

export const partialAgentConnection: ChatSDKPersistedStateConfig<PersistedHumanAgentState> =
  { initialState: { isConnected: true } };

export const noRestoreFlag = (
  state: PublicChatState,
  saved: PersistedState
): unknown[] => [
  // @ts-expect-error The restore flag is gone from public state.
  state.wasLoadedFromBrowser,
  // @ts-expect-error The restore flag is gone from saved state.
  saved.wasLoadedFromBrowser,
];

export const noBuiltInSessionReader: unknown = readCarbonChatSession;
