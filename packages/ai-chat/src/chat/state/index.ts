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

import { attachStorePartition } from '../../sdk/store/attachStorePartition';
import { extendPublicState } from '../../sdk/store/extendPublicState';
import type { PublicStateService } from '../../sdk/services/PublicStateService';
import type { AppStore } from '../../sdk/store/appStore';
import type { PublicConfig } from '../../types/config/PublicConfig';
import type { ConversationState } from '../../types/state/AppState';
import type { ViewPersistedState } from '../../types/state/ViewPartitionState';
import type { DerivedConfig } from '../../types/state/AppConfig';
import { createInitialViewState } from './initialState';
import { viewPublicFields } from './publicFields';
import { viewReducer } from './reducer';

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
 * @param saved The view fields a saved session gives, if one was saved.
 * @param derivedConfig The values derived from `config`. Boot builds them once, so their warnings print once.
 * @returns Whether this call attached it.
 */
function attachViewState(
  chat: {
    store: AppStore<ConversationState>;
    publicStateService: PublicStateService;
  },
  config: PublicConfig,
  saved: Partial<ViewPersistedState> | null,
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
export { default as viewActions } from './actions';
export * from './defaults';
export { joinPersistedState, viewHalfOf } from './persisted';
export { answerPrompt, closePrompt, openPrompt } from './prompts';
export type { PromptChoice } from './prompts';
