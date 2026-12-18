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
   * Sends a message to your assistant. The chat queues later messages until the promise from the
   * previous call settles. If the promise rejects, the turn fails.
   *
   * The abort signal in `options` fires when the send times out, is stopped, or the conversation
   * restarts.
   *
   * Without it, every send fails, the welcome request included. The message shows as failed,
   * {@link PublicConfig.onError} reports a message communication error, and {@link ChatSDKInstanceMessaging.send | messaging.send}
   * rejects with an error that names this field.
   *
   * Returning nothing instead of a promise is deprecated. 2.0.0 requires a promise.
   */
  customSendMessage?: (
    request: MessageRequest,
    requestOptions: CustomSendMessageOptions,
    instance: I
  ) => Promise<void> | void;

  /**
   * Loads the conversation's history. When set, the chat uses it instead of any other way of
   * fetching history. Changing it after the chat has called it has no effect.
   *
   * The chat copies each message you return before it adds its defaults. Your items stay as they
   * were and aren't frozen. To know a message's ID, set `id` yourself.
   *
   * Until 3.0 the chat also converts history saved by a 1.x chat; {@link migrateHistoryFrom1x} runs the same conversion on stored history.
   */
  customLoadHistory?: (instance: I) => Promise<HistoryItem[]>;
}
