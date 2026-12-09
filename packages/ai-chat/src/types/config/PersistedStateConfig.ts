/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { PersistedState } from '../state/PersistedState';
import type { ChatSDKPersistedStateConfig } from './ChatSDKPersistedStateConfig';

/**
 * The subset of session state that Carbon AI Chat can persist and restore, consumed by
 * {@link PersistedStateConfig}. It is the full internal {@link PersistedState} minus the
 * framework-internal bookkeeping (`version`), so a value produced by
 * {@link PersistedStateConfig.onStateChange} can be handed straight back to
 * {@link PersistedStateConfig.initialState} to restore a session.
 *
 * @category Config
 */
export type PersistableState = Omit<PersistedState, 'version'>;

/**
 * Keeps session state across a page reload, set on {@link PublicConfig.persistedState}. Carbon AI Chat
 * saves no session state on its own: it reads and writes no browser storage. It boots from
 * {@link PersistedStateConfig.initialState} and reports every change to
 * {@link PersistedStateConfig.onStateChange}, and you store the value wherever you like. Without it, a
 * reload starts a fresh session.
 *
 * In 2.0.0 the chat no longer saves session state on its own. Without `persistedState`, a reload
 * starts a fresh session. Set both fields now to keep state across reloads in 1.x and 2.0.0.
 *
 * Round-trip the whole {@link PersistableState} value. Dropping a field such as `disclaimersAccepted`
 * or `humanAgentState` regresses the experience on reload: the disclaimer re-prompts, and an
 * in-progress human-agent chat can't reconnect. `hasSentNonWelcomeMessage` doesn't decide whether the
 * welcome is sent. A mount with no history sends one unless {@link PublicConfigMessaging.skipWelcome}
 * is set.
 *
 * @category Config
 */
export interface PersistedStateConfig extends ChatSDKPersistedStateConfig<PersistableState> {
  /**
   * The session state to boot from: a value you saved from {@link PersistedStateConfig.onStateChange},
   * or only the fields you want to set. Each field you give wins over config. Config fills the fields
   * you leave out, then the chat's defaults. So leave out `viewState` and
   * {@link PublicConfig.openChatByDefault} still opens the main window; give it, and the chat opens to
   * your view instead.
   *
   * The chat reads it once, when it boots. Resolve any asynchronous load (for example from your own
   * backend) before constructing the chat and pass the resolved value here. When omitted, the chat starts a
   * fresh session but still reports changes to {@link PersistedStateConfig.onStateChange}.
   *
   * Give an object field such as `homeScreenState` whole: the chat uses each field you give as it is.
   *
   * A boot never restores an expanded launcher or a pending call to action:
   * `launcherIsExpanded` and `launcherShouldStartCallToActionCounterIfEnabled` always start false.
   *
   * A mount that gets back a chat that's still running, such as a remount with
   * {@link LifecycleConfig.reuseInstance} on, ignores it: the chat keeps its own state and view.
   */
  initialState?: Partial<PersistableState>;

  /**
   * Called once for each change to the persistable session state, so the host can store it wherever it
   * likes (`sessionStorage`, `localStorage`, its own backend, and so on). This is how session state survives
   * a reload: the chat keeps no copy of its own.
   * Changes are compared by value: an update that leaves every field equal isn't reported. The initial view
   * transition is reported once, including a restored open view. A mount that leaves the saved values unchanged
   * makes no call. The argument is the complete {@link PersistableState}; persist it verbatim so it can later seed
   * {@link PersistedStateConfig.initialState}.
   */
  onStateChange?: (state: PersistableState) => void;
}
