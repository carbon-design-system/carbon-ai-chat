/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The prebuilt chat's view partition: its state, actions, reducer, and the
 * view half of saved state. It lives under `view` in the chat's one store, and
 * only the prebuilt chat uses it. Internal; nothing here is exported from a
 * package entry point.
 */

import { attachStorePartition } from '../../sdk/store/attachStorePartition.js';
import { extendPublicState } from '../../sdk/store/extendPublicState.js';
import type { PublicStateService } from '../../sdk/services/PublicStateService.js';
import type { AppStore } from '../../sdk/store/appStore.js';
import type { PublicConfig } from '../../types/config/PublicConfig.js';
import type { ConversationState } from '../../types/state/AppState.js';
import type { ViewPersistedState } from '../../types/state/ViewPartitionState.js';
import type { DerivedConfig } from '../../types/state/AppConfig.js';
import { createInitialViewState } from './initialState.js';
import { viewPublicFields } from './publicFields.js';
import { viewReducer } from './reducer.js';

/** Where the view partition lives in the chat's store. */
const VIEW_PARTITION_KEY = 'view';

/**
 * Attaches the view partition to a chat, and adds the public fields it holds.
 * Attaching to a chat that already has it does nothing, so view state lives as
 * long as the chat.
 *
 * @param chat The chat to attach to: its store and public state.
 * @param chat.store The chat's one store.
 * @param chat.publicStateService The chat's public state, which gains the view's fields.
 * @param config The host's config.
 * @param saved The saved view half to restore, if a session was saved.
 * @param derivedConfig The values derived from `config`. Boot builds them once, so their warnings print once.
 * @returns Whether this call attached it.
 */
function attachViewState(
  chat: {
    store: AppStore<ConversationState>;
    publicStateService: PublicStateService;
  },
  config: PublicConfig,
  saved: ViewPersistedState | null,
  derivedConfig: DerivedConfig
): boolean {
  const attached = attachStorePartition(
    chat,
    VIEW_PARTITION_KEY,
    viewReducer,
    createInitialViewState(config, saved, derivedConfig)
  );
  if (attached) {
    extendPublicState(chat, viewPublicFields);
  }
  return attached;
}

export { attachViewState };
export { default as viewActions } from './actions.js';
export * from './defaults.js';
export { joinPersistedState, viewHalfOf } from './persisted.js';
export { answerPrompt, closePrompt, openPrompt } from './prompts.js';
export type { PromptChoice } from './prompts.js';
