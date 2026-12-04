/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import isEqual from 'lodash-es/isEqual.js';

import type { ServiceManager } from '../../sdk/services/ServiceManager';
import type { AppStore } from '../../sdk/store/appStore';
import { loadSavedSession } from '../../sdk/store/doCreateStore';
import { toPersistableState } from '../../sdk/store/persistenceUtils';
import type { PublicConfig } from '../../types/config/PublicConfig';
import type { AppState } from '../../types/state/AppState';
import type { DerivedConfig } from '../../types/state/AppConfig';
import {
  attachViewState,
  closePrompt,
  joinPersistedState,
  viewHalfOf,
} from '../state';

/**
 * The prebuilt chat's store: the conversation partition plus the view
 * partition the shell attached at boot.
 */
function chatStore(
  serviceManager: Pick<ServiceManager, 'store'>
): AppStore<AppState> {
  return serviceManager.store as unknown as AppStore<AppState>;
}

/**
 * Saves the session whenever either half of it changes. By default it goes to
 * session storage. When the host owns persistence (`config.persistedState`),
 * it goes to the host's `onStateChange` instead, whenever the persistable
 * values differ from the last value the host has: the `initialState` it
 * passed, then the last value reported. A change to anything else, such as
 * input text, saves nothing.
 *
 * Host calls wait for each mount's first view change to settle. Until then
 * nothing is reported; when it settles, one call reports the state if it
 * differs. A remount closes the gate again and keeps the last reported value.
 */
function saveSessionOnChange(serviceManager: ServiceManager) {
  const store = chatStore(serviceManager);
  let previousConversation = store.getState().persistedToBrowserStorage;
  let previousView = store.getState().view.persistedToBrowserStorage;
  // The last value the host has. None counts as different from any state.
  let hostValue: unknown =
    store.getState().config.public.persistedState?.initialState;
  let settled = store.getState().view.initialViewChangeComplete;
  store.subscribe(() => {
    const { persistedToBrowserStorage, view, config } = store.getState();
    const sliceChanged =
      previousConversation !== persistedToBrowserStorage ||
      previousView !== view.persistedToBrowserStorage;
    previousConversation = persistedToBrowserStorage;
    previousView = view.persistedToBrowserStorage;
    const persistedStateConfig = config.public.persistedState;
    const hostOwned = Boolean(
      persistedStateConfig?.initialState || persistedStateConfig?.onStateChange
    );

    const justSettled = view.initialViewChangeComplete && !settled;
    settled = view.initialViewChangeComplete;
    if (!hostOwned) {
      if (sliceChanged) {
        serviceManager.userSessionStorageService?.persistSession(
          joinPersistedState(
            persistedToBrowserStorage,
            view.persistedToBrowserStorage
          )
        );
      }
      return;
    }
    if (!settled || (!justSettled && !sliceChanged)) {
      return;
    }
    const persistableState = toPersistableState(
      joinPersistedState(
        persistedToBrowserStorage,
        view.persistedToBrowserStorage
      )
    );
    if (!isEqual(hostValue, persistableState)) {
      hostValue = persistableState;
      persistedStateConfig.onStateChange?.(persistableState);
    }
  });
}

/**
 * Closes a connect card's prompt once the agent chat it would leave stops
 * being suspended, as the card does while it's mounted. It runs for as long as
 * the chat, so a prompt kept open across a reuse remount follows the rule too.
 */
function closeCardPromptOnResume(serviceManager: ServiceManager) {
  const store = chatStore(serviceManager);
  serviceManager.publicStateService.select(
    (state) => state.humanAgent.isSuspended,
    (isSuspended) => {
      const { prompt } = store.getState().view;
      if (!isSuspended && prompt?.kind === 'humanAgent') {
        closePrompt(store, prompt.id);
      }
    }
  );
}

/**
 * Attaches the view partition at boot, restoring the view half of a saved
 * session, and starts saving the session. The conversation restored its own
 * half when it created the store. A chat that already has its view does
 * nothing.
 */
function attachChatView(
  serviceManager: ServiceManager,
  publicConfig: PublicConfig,
  derivedConfig: DerivedConfig
) {
  const saved = loadSavedSession(publicConfig, serviceManager);
  if (
    attachViewState(
      serviceManager,
      publicConfig,
      saved && { state: viewHalfOf(saved.state), source: saved.source },
      derivedConfig
    )
  ) {
    saveSessionOnChange(serviceManager);
    closeCardPromptOnResume(serviceManager);
  }
}

export { attachChatView, chatStore };
