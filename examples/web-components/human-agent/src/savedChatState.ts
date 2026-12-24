/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The host's own copy of the chat's state, so a live agent chat survives a
 * reload.
 *
 * Demonstrates: saving the value `persistedState.onStateChange` reports and
 * reading it back as `persistedState.initialState`. That value includes
 * `humanAgentState`: whether an agent chat was live, and what the service desk
 * saved through `updatePersistedState`. With it, the chat reconnects after a
 * reload and the desk gets its own state back. The value is tagged with the
 * library version, so a value another release saved is dropped.
 *
 * APIs exercised:
 *   - `VERSION`
 *   - `PersistableState`
 *
 * Start reading at: `loadChatState()`.
 */

import { type PersistableState, VERSION } from '@carbon/ai-chat';

/**
 * One key per chat. A page with two chats gives each its own namespace and its
 * own key, so one chat never boots from the other's state.
 */
const STORAGE_KEY = 'human-agent-example:chat';

/** What this example stores: the chat's state, and the release that saved it. */
interface SavedChatState {
  version: string;
  state: PersistableState;
}

/**
 * Where the value lives. `sessionStorage` keeps one copy per tab, and closing
 * the tab clears it. Swap in `localStorage` to share the value across tabs and
 * keep it after the tab closes. To follow the user to another device, save the
 * value in your back end instead. That read is asynchronous, so finish it before
 * you mount the chat, which reads `initialState` only when it boots.
 */
function storage(): Storage {
  return window.sessionStorage;
}

/**
 * Reads the saved state, or returns `undefined` to start a fresh session.
 * Call it each time the chat mounts, not once at page load, so a later mount
 * gets the latest value.
 */
function loadChatState(): PersistableState | undefined {
  try {
    const saved: SavedChatState | null = JSON.parse(
      storage().getItem(STORAGE_KEY) ?? 'null'
    );
    // The saved state's shape can change between releases, prereleases
    // included, so only a value this exact release saved is used.
    if (saved?.version === VERSION) {
      return saved.state;
    }
    storage().removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked, as in some embedded frames, or the value is
    // unreadable: start fresh.
  }
  return undefined;
}

/**
 * Saves the whole value the chat reports. Every field matters on the next
 * load: drop `humanAgentState`, and a live agent chat can't reconnect.
 */
function saveChatState(state: PersistableState) {
  try {
    const saved: SavedChatState = { version: VERSION, state };
    storage().setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage is blocked or full: the next load starts fresh.
  }
}

export { loadChatState, saveChatState };
