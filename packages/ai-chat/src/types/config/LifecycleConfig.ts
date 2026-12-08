/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKLifecycleConfig } from './ChatSDKLifecycleConfig';

/**
 * How long the chat's conversation outlives the element that shows it. It extends
 * {@link ChatSDKLifecycleConfig} with `onUnmount`, which chooses whether removing the chat keeps
 * its conversation or ends it.
 *
 * Removing the chat from the page releases it rather than shutting it down. It keeps running for
 * {@link ChatSDKLifecycleConfig.releaseGraceMs}, and a chat mounted on the same namespace inside
 * that window picks up the running conversation, with its transcript and any live human agent
 * conversation. Nothing tells your code which one it got. To seed a welcome message once, check
 * `instance.state.get().messages.length` rather than counting mounts.
 *
 * The namespace identifies the chat: two chats on screen with the same namespace, or both with
 * none, are an error. The second one doesn't render, and reports the error through `onError` and
 * the console. Give each chat its own namespace.
 *
 * Each mount gets its own {@link ChatInstance}. After a remount, calls on the old mount's instance
 * still reach the running chat, but the event handlers and state listeners added through it stop.
 * Add them again in `onBeforeRender`, which runs for every mount. Once the chat shuts down, every
 * instance it handed out rejects its promise calls and logs a console error for the rest.
 *
 * A web component takes it through its `lifecycle` property, or as a JSON `lifecycle` attribute.
 *
 * @example Start a new chat whenever the chat is removed
 * ```tsx
 * <ChatContainer
 *   namespace="support"
 *   lifecycle={{ onUnmount: 'destroy' }}
 *   messaging={{ customSendMessage }}
 * />
 * ```
 *
 * @category Config
 */
export interface LifecycleConfig extends ChatSDKLifecycleConfig {
  /**
   * What removing the chat from the page does. `'release'`, the default, keeps the conversation
   * alive for the grace window, so a remount picks it up. `'destroy'` ends it for good: a live human
   * agent conversation ends, saved session state is cleared, and the next mount starts a new chat
   * once that end finishes. When your app owns that storage through
   * {@link PublicConfig.persistedState}, its `onStateChange` gets the cleared value instead. Use
   * `'destroy'` where a remount must start fresh, such as on logout.
   *
   * It's read when the chat is removed, so a config change before then counts.
   *
   * @example Start a new chat for each user
   * ```tsx
   * <ChatContainer
   *   key={user.id}
   *   namespace="support"
   *   lifecycle={{ onUnmount: 'destroy' }}
   *   messaging={{ customSendMessage }}
   * />
   * ```
   */
  onUnmount?: 'release' | 'destroy';
}
