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
 * Hands session-state persistence to the host page, set on {@link PublicConfig.persistedState}. By
 * default Carbon AI Chat stores session state in the browser's `sessionStorage`; providing either
 * field replaces that built-in storage — the chat no longer reads or writes `sessionStorage` and
 * instead boots from {@link PersistedStateConfig.initialState} and reports every change to
 * {@link PersistedStateConfig.onStateChange}. When neither field is set, the default `sessionStorage`
 * behavior is unchanged.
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
   * The chat uses it in place of reading `sessionStorage`, even when you set no
   * {@link PersistedStateConfig.onStateChange}. Resolve any asynchronous load (for example from your own
   * backend) before constructing the chat and pass the resolved value here. When omitted, the chat starts a
   * fresh session but still reports changes to {@link PersistedStateConfig.onStateChange}.
   *
   * Object fields such as `homeScreenState` aren't partial: give each one whole.
   *
   * A boot never restores an expanded launcher or a pending call to action:
   * `launcherIsExpanded` and `launcherShouldStartCallToActionCounterIfEnabled` always start false, as
   * they do for a session restored from `sessionStorage`.
   *
   * A mount that gets back a chat that's still running, such as a remount with
   * {@link LifecycleConfig.reuseInstance} on, ignores it: the chat keeps its own state and view.
   *
   * At boot, {@link PersistedStateConfig.onStateChange} is called only when the booted state differs from
   * this value. So a full value saved from it, booted as given, makes no call, and a partial value gets
   * one call with the whole state.
   */
  initialState?: Partial<PersistableState>;

  /**
   * Called when the persistable session state differs from the last value you have, so the host can
   * store it wherever it likes (its own backend, `localStorage`, and so on). Replaces the internal
   * `sessionStorage` write. The last value you have is the {@link PersistedStateConfig.initialState} you
   * passed, then the last value this callback gave you. Values are compared field by field, so an update
   * that leaves every field equal isn't reported. The argument is the complete {@link PersistableState};
   * persist it verbatim so it can later seed {@link PersistedStateConfig.initialState}.
   *
   * At boot, the chat calls it at most once, after the mount's first view change settles: when the change
   * is made, when a `view:pre:change` handler cancels it, or when it fails. The call comes before
   * {@link ChatContainerProps.onAfterRender | onAfterRender}. A change made before then, such as a message
   * added in {@link ChatContainerProps.onBeforeRender | onBeforeRender}, is part of that call. So:
   *
   * - With no `initialState`, it's called once with the whole state.
   * - With a partial `initialState`, it's called once with the whole state.
   * - With a full `initialState` that boots as given, it isn't called.
   * - A mount that gets back a chat that's still running compares with the last value it gave you, so a
   *   remount that reopens the same view makes no call. A remount turns off a pending launcher call to
   *   action, so it makes one call if that was still on.
   * - A first view change that never settles, such as a `view:pre:change` handler that never resolves,
   *   means no call for that mount's changes. A destroy still reports the cleared value.
   *
   * When {@link LifecycleConfig.onUnmount} is `'destroy'`, the chat clears the session and calls it once
   * more with the cleared value. Its view is the one a new chat with this config opens to, so a boot from
   * it opens as a new chat would.
   */
  onStateChange?: (state: PersistableState) => void;
}
