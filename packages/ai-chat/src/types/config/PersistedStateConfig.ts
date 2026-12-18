/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { PersistedState } from '../state/PersistedState';

/**
 * The subset of session state that Carbon AI Chat can persist and restore, consumed by
 * {@link PersistedStateConfig}. It is the full internal {@link PersistedState} minus the
 * framework-internal bookkeeping (`version` and `wasLoadedFromBrowser`), so a value produced by
 * {@link PersistedStateConfig.onStateChange} can be handed straight back to
 * {@link PersistedStateConfig.initialState} to restore a session.
 *
 * @category Config
 */
export type PersistableState = Omit<
  PersistedState,
  'version' | 'wasLoadedFromBrowser'
>;

/**
 * Saves state outside the chat and restores it on the next start. Store the value
 * {@link PersistedStateConfig.onStateChange} receives, and pass the last one back as
 * {@link PersistedStateConfig.initialState}. The prebuilt chat uses it for its whole session, set on
 * {@link ChatUIConfig.persistedState}. A conversation with no interface uses it for its
 * `humanAgentState` setting, which saves only the human agent connection.
 *
 * In the prebuilt chat, Carbon AI Chat stores session state in the browser's `sessionStorage` by
 * default. Providing either field replaces that built-in storage: the chat no longer reads or writes
 * `sessionStorage`, and instead boots from `initialState` and reports every change to
 * `onStateChange`. When neither field is set, the default `sessionStorage` behavior is unchanged.
 *
 * In 2.0.0 the chat no longer saves session state on its own. Without `persistedState`, a reload
 * starts a fresh session. Set both fields now to keep state across reloads in 1.x and 2.0.0.
 *
 * Round-trip the whole {@link PersistableState} value. Dropping a field such as `disclaimersAccepted`
 * or `humanAgentState` regresses the experience on reload: the disclaimer re-prompts, and an
 * in-progress human-agent chat can't reconnect. `hasSentNonWelcomeMessage` doesn't decide whether the
 * welcome is sent. A mount with no history sends one unless {@link ChatUIMessagingConfig.skipWelcome}
 * is set.
 *
 * A restored prebuilt session never restores an expanded launcher or a pending call to action:
 * `launcherIsExpanded` and `launcherShouldStartCallToActionCounterIfEnabled` always start false, as
 * they do for a session restored from `sessionStorage`. In 1.x, passing any `initialState` counts as
 * a restored session, so {@link ChatUIConfig.openChatByDefault} doesn't open the window. The prebuilt
 * chat compares changes by value: an update that leaves every field equal isn't reported, and a mount
 * that leaves the saved values unchanged makes no call. It reports its initial view transition once,
 * including a restored open view.
 *
 * @typeParam S The state that is saved and restored. Defaults to the prebuilt chat's whole session.
 * @category Config
 * @category SDK
 */
export interface PersistedStateConfig<S = PersistableState> {
  /**
   * The saved state to start from: a value you saved from {@link PersistedStateConfig.onStateChange},
   * or one you build. When restoring, pass back the whole value you saved. Resolve any asynchronous load
   * (for example from your own backend) before constructing the chat and pass the resolved value here.
   * When omitted, the chat starts fresh but still reports changes to
   * {@link PersistedStateConfig.onStateChange}.
   */
  initialState?: S;

  /**
   * Called when the saved state changes, so the host can store it wherever it likes (its own backend,
   * `localStorage`, and so on). The argument is the complete state; persist it verbatim so it can later
   * seed {@link PersistedStateConfig.initialState}.
   */
  onStateChange?: (state: S) => void;
}
