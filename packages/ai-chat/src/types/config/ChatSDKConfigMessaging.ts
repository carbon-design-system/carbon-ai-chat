/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKInstance } from '../instance/ChatSDKInstance';
import type { CustomSendMessageOptions } from './MessagingConfig';
import type { MessageRequest } from '../messaging/Messages';
import type { HistoryItem } from '../messaging/History';

/**
 * Messaging settings for a conversation with no interface. {@link PublicConfigMessaging} extends it
 * with the settings for the prebuilt chat's loading indicator and stop button.
 *
 * A `createChatSDK` function that starts a conversation with no interface arrives with the
 * `@carbon/ai-chat/sdk` entry point in a 2.x minor release.
 *
 * @typeParam I The instance each callback receives. Defaults to the instance of a conversation with
 * no interface; the prebuilt chat passes {@link ChatInstance}.
 * @category SDK
 */
export interface ChatSDKConfigMessaging<
  I extends ChatSDKInstance = ChatSDKInstance,
> {
  /**
   * Starts a new conversation empty, instead of requesting a welcome message. A change after the
   * conversation has started takes effect at the next restart.
   */
  skipWelcome?: boolean;

  /**
   * How long a send may go unanswered, in seconds, before it fails and the abort signal passed to
   * {@link PublicConfigMessaging.customSendMessage} fires. The default is 150 seconds. Set it to 0 to
   * turn the timeout off. A call to {@link ChatInstanceMessaging.upsertMessage} for the turn ends
   * the wait.
   *
   * @deprecated Unchanged on 1.x. In 2.0.0 the chat no longer times out a request, and this
   * setting is removed. Time the request in your {@link PublicConfigMessaging.customSendMessage}
   * and reject its promise. To switch now, set this to `0`.
   */
  messageTimeoutSecs?: number;

  /**
   * Sends a message to your assistant. Return a promise: mark the callback `async`, or return one.
   * The chat holds later messages in a queue until this promise settles. If it rejects, the turn
   * fails.
   *
   * The abort signal in `requestOptions` fires with a {@link CancellationReason} when you call
   * {@link ChatSDKInstanceMessaging.stop}, the conversation restarts or is cleared, the chat is
   * removed, or you end the turn with {@link ChatSDKInstanceMessaging.failTurn}. It also fires when
   * the request outlasts the deprecated {@link ChatSDKConfigMessaging.messageTimeoutSecs}.
   *
   * Without it, every send fails, the welcome request included. The message shows as failed,
   * {@link PublicConfig.onError} reports a message communication error, and {@link ChatInstance.send}
   * rejects with an error that names this field.
   */
  customSendMessage?: (
    request: MessageRequest,
    requestOptions: CustomSendMessageOptions,
    instance: I
  ) => Promise<void>;

  /**
   * Loads the conversation's history. When set, the chat uses it instead of any other way of
   * fetching history. Return a promise that resolves with the history items: mark the callback
   * `async`, or return one.
   *
   * The chat calls it once, when it first loads the conversation, and not again on a restart.
   * Changing it after that call has no effect. If the promise rejects, {@link ChatSDKConfig.onError}
   * reports {@link OnErrorType.HYDRATION}, the conversation's `status` becomes `'error'`, and the
   * chat sends no welcome request.
   */
  customLoadHistory?: (instance: I) => Promise<HistoryItem[]>;
}
