/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ChatInstance } from '../instance/ChatInstance';
import type { ChatSDKConfigMessaging } from './ChatSDKConfigMessaging';
import { CustomSendMessageOptions } from './MessagingConfig';
import { MessageRequest } from '../messaging/Messages';
import { HistoryItem } from '../messaging/History';

/**
 * Config options for controlling messaging. It has the messaging settings of a conversation with no
 * interface, plus the two settings that control the prebuilt chat's loading indicator and stop button.
 *
 * @category Config
 */
export interface PublicConfigMessaging extends ChatSDKConfigMessaging<ChatInstance> {
  /**
   * Indicates if Carbon AI Chat should make a request for the welcome message when a new conversation begins. If this is
   * true, then Carbon AI Chat will start with an empty conversation.
   *
   * **Manual session management required**: Changes to this property after conversation has started have no effect.
   * To apply new welcome behavior, call `instance.messaging.restartConversation()`.
   */
  skipWelcome?: boolean;

  /**
   * Changes the message timeout, in seconds. The default is 150 seconds. Set to 0 to disable the timeout.
   * If no response arrives in this window, the chat shows an error and sends an abort signal to
   * {@link PublicConfigMessaging.customSendMessage}. Calling {@link ChatInstanceMessaging.addMessage},
   * {@link ChatInstanceMessaging.addMessageChunk}, or {@link ChatInstanceMessaging.upsertMessage} ends this timeout window.
   *
   * @deprecated Unchanged on 1.x. In 2.0.0 the chat no longer times out a request, and this setting is removed. Time
   * the request in your {@link PublicConfigMessaging.customSendMessage} and reject its promise. To switch now, set this
   * to `0`.
   */
  messageTimeoutSecs?: number;

  /**
   * A callback for Carbon AI Chat to use to send messages to your assistant.
   *
   * Carbon AI Chat will queue up any additional user messages until the Promise from a previous call to customSendMessage
   * has resolved. If you do not make customSendMessage async, it will be up to you to manage what happens when a message is
   * sent when the previous is still processing. If the Promise rejects, an error indicator will be displayed next to the user's message.
   *
   * If the request takes longer than PublicConfigMessaging.messageTimeoutSecs than the AbortSignal will be sent.
   *
   * Without it, every send fails, the welcome request included. The message shows as failed,
   * {@link PublicConfig.onError} reports a message communication error, and {@link ChatInstanceMessaging.send | messaging.send} rejects with
   * an error that names this field.
   *
   * Returning nothing instead of a promise is deprecated. 2.0.0 requires a promise.
   */
  customSendMessage?: (
    request: MessageRequest,
    requestOptions: CustomSendMessageOptions,
    instance: ChatInstance
  ) => Promise<void> | void;

  /**
   * This is a callback function that is used by Carbon AI Chat to retrieve history data for populating the Carbon AI Chat. If
   * this function is defined, it will be used instead of any other mechanism for fetching history.
   *
   * If this function is mutated after it was initially called, the chat does not re-call it.
   *
   * The chat copies each message you return, as {@link ChatInstanceMessaging.insertHistory} does. Your items stay as
   * they were and aren't frozen. To know a message's ID, set `id` yourself.
   *
   * Until 3.0 the chat also converts history saved by a 1.x chat; {@link migrateHistoryFrom1x} runs the same conversion on stored history.
   */
  customLoadHistory?: (instance: ChatInstance) => Promise<HistoryItem[]>;

  /**
   * Controls how long AI chat should wait before showing the loading indicator, in seconds. The default is 4 seconds.
   * If set to 0, the chat will never show the loading indicator on its own. This is tied to either
   * {@link ChatInstanceMessaging.addMessage} or {@link ChatInstanceMessaging.addMessageChunk} being called after this
   * message was sent. If neither of those methods are called with in the window defined here, the loading indicator
   * will be shown.
   *
   * @deprecated Unchanged on 1.x. In 2.0.0 the chat no longer shows the loading indicator on its own, and this setting
   * is removed. Drive the indicator with {@link ChatInstance.updateIsMessageLoadingCounter}, or read
   * `instance.state.get().status`, which is `'submitted'` while the chat waits for a reply. To switch now, set this
   * to `0`.
   */
  messageLoadingIndicatorTimeoutSecs?: number;

  /**
   * Controls when the stop streaming button becomes visible during message streaming.
   *
   * This setting is independent of how you deliver the response — it is applied when
   * `customSendMessage` is called, before either flow has started.
   *
   * Without it, the two flows reach the same result by their own route.
   * {@link ChatInstanceMessaging.addMessageChunk} shows the button on the first partial
   * chunk marked `cancellable`, and hides it at the response's
   * {@link FinalResponseChunk | `final_response` chunk}.
   * {@link ChatInstanceMessaging.upsertMessage} shows it on
   * the first upsert recorded as {@link MessageState.STREAMING} whose message carries
   * `streaming_metadata.cancellable`, and hides it once that message reaches
   * {@link MessageState.COMPLETE} or {@link MessageState.ERROR}.
   *
   * You must have {@link PublicConfigMessaging.customSendMessage} return a promise for
   * this setting to work correctly.
   *
   * When `true`, the stop button appears immediately when `customSendMessage` is called,
   * allowing users to cancel requests before the first streaming chunk arrives. This is
   * useful for slow-starting requests or when you want to give users immediate control
   * over long-running operations. The button will remain visible as long as there is an
   * active streaming message, even if the initial message promise resolves.
   *
   * When `false` (default), the stop button only appears after the first streaming chunk
   * arrives with `cancellable: true` metadata, maintaining backward compatibility with
   * existing behavior.
   *
   */
  showStopButtonImmediately?: boolean;
}
