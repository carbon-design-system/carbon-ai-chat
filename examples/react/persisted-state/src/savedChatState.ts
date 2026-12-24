/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The host's own copy of the chat's state and its transcript.
 *
 * Demonstrates: saving the value `persistedState.onStateChange` reports and
 * reading it back as `persistedState.initialState`, under one storage key per
 * chat, tagged with the library version so a value another release saved is
 * dropped. The saved state holds no messages, so the transcript is saved
 * beside it and returned from `messaging.customLoadHistory`.
 *
 * APIs exercised:
 *   - `VERSION`
 *   - `PersistableState`
 *   - `HistoryItem`
 *
 * Start reading at: `loadChatState()`, then `loadTranscript()`.
 */

import {
  type HistoryItem,
  type MessageRequest,
  type MessageResponse,
  type PersistableState,
  VERSION,
} from '@carbon/ai-chat';

/**
 * One key per chat. A page with two chats gives each its own namespace and its
 * own key, so one chat never boots from the other's state.
 */
const STORAGE_KEY = 'persisted-state-example:chat';

/** The chat's transcript, kept apart from its state. */
const TRANSCRIPT_KEY = 'persisted-state-example:transcript';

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
 * load: drop one, and that part of the session comes back fresh.
 */
function saveChatState(state: PersistableState) {
  try {
    const saved: SavedChatState = { version: VERSION, state };
    storage().setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage is blocked or full: the next load starts fresh.
  }
}

/** What this example stores for the transcript: its messages, and the release that saved them. */
interface SavedTranscript {
  version: string;
  items: HistoryItem[];
}

/**
 * Reads the saved transcript for `messaging.customLoadHistory`, or returns an
 * empty one. The chat shows these messages when it boots, so it stays in the
 * conversation after a reload and its home screen stays closed.
 */
function loadTranscript(): HistoryItem[] {
  try {
    const saved: SavedTranscript | null = JSON.parse(
      storage().getItem(TRANSCRIPT_KEY) ?? 'null'
    );
    if (saved?.version === VERSION) {
      return saved.items;
    }
    storage().removeItem(TRANSCRIPT_KEY);
  } catch {
    // Storage is blocked or the value is unreadable: start with no messages.
  }
  return [];
}

/** Adds one message, the user's or the assistant's, to the saved transcript. */
function saveToTranscript(message: MessageRequest | MessageResponse) {
  try {
    const saved: SavedTranscript = {
      version: VERSION,
      items: [...loadTranscript(), { message, time: new Date().toISOString() }],
    };
    storage().setItem(TRANSCRIPT_KEY, JSON.stringify(saved));
  } catch {
    // Storage is blocked or full: this message won't come back after a reload.
  }
}

export { loadChatState, loadTranscript, saveChatState, saveToTranscript };
