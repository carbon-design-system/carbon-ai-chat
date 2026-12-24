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
 * interface, plus the setting that controls the prebuilt chat's stop button.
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
   * Sends a message to your assistant. Return a promise: mark the callback `async`, or return one.
   * The chat holds later messages in a queue until this promise settles. If it rejects, the turn
   * fails and an error indicator shows next to the user's message.
   *
   * The abort signal in `requestOptions` fires with a {@link CancellationReason} when the user
   * selects Stop or you call {@link ChatInstanceMessaging.stop}, the conversation restarts or is
   * cleared, the chat is removed from the page, or you end the turn with
   * {@link ChatInstanceMessaging.failTurn}.
   *
   * The chat never fails a turn because time passed. If this promise never settles, the turn stays
   * `'submitted'` and later messages wait. To limit how long a request may take, time it yourself
   * and reject. The chat also never shows a loading indicator on its own. To show one, call
   * {@link ChatInstance.updateIsMessageLoadingCounter}.
   *
   * Without it, every send fails, the welcome request included. The message shows as failed,
   * {@link PublicConfig.onError} reports a message communication error, and {@link ChatInstanceMessaging.send} rejects with
   * an error that names this field.
   */
  customSendMessage?: (
    request: MessageRequest,
    requestOptions: CustomSendMessageOptions,
    instance: ChatInstance
  ) => Promise<void>;

  /**
   * Loads the conversation's history to populate the chat. When set, the chat uses it instead of
   * any other way of fetching history. Return a promise that resolves with the history items: mark
   * the callback `async`, or return one.
   *
   * The chat calls it once, when it first loads the conversation, and not again on a restart.
   * Changing it after that call has no effect. If the promise rejects, {@link PublicConfig.onError}
   * reports {@link OnErrorType.HYDRATION}, the conversation's `status` becomes `'error'`, and the
   * chat sends no welcome request.
   */
  customLoadHistory?: (instance: ChatInstance) => Promise<HistoryItem[]>;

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
