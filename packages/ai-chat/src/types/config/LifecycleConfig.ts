/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { LifecycleConfig } from './ChatSDKLifecycleConfig';

/**
 * How long the chat's conversation outlives the element that shows it. It extends
 * {@link LifecycleConfig}, whose `releaseGraceMs` it shares with a conversation with no interface,
 * with `reuseInstance`, which turns reuse on, and
 * `onUnmount`, which chooses whether removing the chat keeps its conversation or ends it.
 *
 * With reuse on, removing the chat from the page releases it rather than shutting it down. It keeps
 * running for {@link ChatUILifecycleConfig.releaseGraceMs}, and a chat mounted on the same
 * namespace inside that window picks up the running conversation, with its transcript and any live
 * human agent conversation.
 *
 * Every mount of a running chat gets the same {@link ChatUIInstance}. Don't use that to tell a new
 * chat from a running one: nothing tells your code which one it got. To seed a welcome message
 * once, check `instance.state.get().messages.length` rather than counting mounts.
 *
 * Event handlers and state listeners added through the instance last as long as the chat: through
 * a remount, until you remove them, the grace window runs out, or the chat is destroyed. Because
 * `onBeforeRender` runs for every mount, add each listener once and remove it in your cleanup.
 *
 * A web component takes it through its `lifecycle` property, or as a JSON `lifecycle` attribute.
 *
 * @example Keep the conversation through a remount
 * ```tsx
 * <ChatContainer
 *   namespace="support"
 *   lifecycle={{ reuseInstance: true }}
 *   messaging={{ customSendMessage }}
 * />
 * ```
 *
 * @category Config
 */
export interface ChatUILifecycleConfig extends LifecycleConfig {
  /**
   * Keeps the conversation alive across a remount. Defaults to `false`, so each mount starts a new
   * chat and removing it shuts its chat down at once.
   *
   * With it on, the chat's namespace identifies it: two chats on screen with the same namespace,
   * or both with none, are an error. The second one doesn't render, and reports the error
   * through `onError` and the console. Give each chat its own namespace.
   *
   * It's read when the chat starts, so changing it takes effect at the next mount. In 2.0.0
   * every chat reuses, and this setting is removed.
   *
   * @deprecated Removed in 2.0.0, where every chat keeps its conversation across a remount. Set it
   * to `true` now to get that behavior on 1.x.
   */
  reuseInstance?: boolean;

  /**
   * What removing the chat from the page does when {@link ChatUILifecycleConfig.reuseInstance} is on.
   * `'release'`, the default, keeps the conversation alive for the grace window, so a remount picks
   * it up. `'destroy'` ends it for good: a live human agent conversation ends, saved session state
   * is cleared, and the next mount starts a new chat once that end finishes. When your app owns
   * that storage through {@link ChatUIConfig.persistedState}, its `onStateChange` gets the cleared
   * value instead. Use `'destroy'` where a remount must start fresh, such as on logout.
   *
   * It's read when the chat is removed, so a config change before then counts. With
   * `reuseInstance` off, removing the chat always shuts it down and keeps saved session state, so
   * this setting does nothing.
   *
   * @example Start a new chat for each user
   * ```tsx
   * <ChatContainer
   *   key={user.id}
   *   namespace="support"
   *   lifecycle={{ reuseInstance: true, onUnmount: 'destroy' }}
   *   messaging={{ customSendMessage }}
   * />
   * ```
   */
  onUnmount?: 'release' | 'destroy';
}
