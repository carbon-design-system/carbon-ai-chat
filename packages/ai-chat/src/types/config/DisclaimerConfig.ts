/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Configuration for the disclaimer screen, consumed by {@link PublicConfig.disclaimer}.
 *
 * Until the user accepts the disclaimer, the chat loads nothing. It doesn't call
 * {@link PublicConfigMessaging.customLoadHistory}, reconnect a saved human agent chat, or send the welcome request
 * to {@link PublicConfigMessaging.customSendMessage}. When the user accepts, the
 * {@link BusEventType.DISCLAIMER_ACCEPTED} handlers run, and then the chat loads. An acceptance the chat already has,
 * such as one restored through {@link PublicConfig.persistedState}, counts: the disclaimer doesn't show, and
 * the chat loads when it opens.
 *
 * Calls from your own code wait too, while the disclaimer holds a load that hasn't started.
 * {@link ChatInstanceMessaging.send} and {@link ChatInstanceServiceDeskActions.startConversation} wait, and their
 * promises stay pending until the user accepts, or for good if the user never does. Then they start in the order you
 * made them. A restart, a clear, or removing the chat while they wait ends them: a send resolves unsent, and a start
 * rejects. A chat kept for a remount (see {@link LifecycleConfig.releaseGraceMs}) keeps them waiting for the next
 * mount, and ends them if the grace window runs out. Calls you make while your `disclaimerAccepted` handlers run
 * don't wait.
 *
 * On a chat that has loaded, a disclaimer that shows again, such as after `disclaimerHTML` changes, holds only the
 * load that a restart starts.
 *
 * @category Config
 */
export interface DisclaimerPublicConfig {
  /**
   * If the disclaimer is turned on. Defaults to `false`.
   */
  isOn?: boolean;

  /**
   * HTML content to show in disclaimer.
   */
  disclaimerHTML: string;
}
