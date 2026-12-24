/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { JSONContent } from '@tiptap/core';
import type { MessageResponse, StreamChunk } from '../messaging/Messages';
import type { HistoryItem } from '../messaging/History';
import { BusEventSend } from '../events/eventBusTypes';
import type { ChatSDKInstanceMessaging } from './ChatSDKInstanceMessaging';

/**
 * Lifecycle state passed to {@link ChatInstanceMessaging.upsertMessage} to describe the
 * message's state after the upsert completes. Carbon AI Chat tracks this state internally;
 * it is never written onto a {@link MessageResponse}.
 *
 * `addMessage`, `addMessageChunk`, and `upsertMessage` may all target the same message
 * id. Carbon AI Chat records the state per id and fires `pre:receive` and `receive` each
 * time the message moves into {@link COMPLETE} from another state, so a message that goes
 * from COMPLETE to ERROR and back to COMPLETE fires them twice.
 * {@link ChatInstanceMessaging.addMessage} on an id that an upsert already completed fires
 * them again. Mixing the flows this way isn't recommended or fully tested, though.
 *
 * @category Messaging
 * @category SDK
 */
export enum MessageState {
  /**
   * The message is still being constructed and further updates are expected. The
   * "stop streaming" affordance remains available while a message is in this state if
   * any item carries `streaming_metadata.cancellable: true`.
   */
  STREAMING = 'streaming',

  /**
   * The message has reached its final shape. Carbon AI Chat fires
   * {@link BusEventType.PRE_RECEIVE} and {@link BusEventType.RECEIVE} when a message
   * transitions into this state from any other state, including the case where no
   * message with this ID previously existed.
   */
  COMPLETE = 'complete',

  /**
   * The message terminated in an error condition. The chat displays the message as-is
   * and does not fire {@link BusEventType.PRE_RECEIVE} or {@link BusEventType.RECEIVE}
   * when a message transitions into this state. Treat `ERROR` as terminal — subsequent
   * upserts targeting the same id are still accepted but should be rare.
   */
  ERROR = 'error',
}

/**
 * The updater function passed to {@link ChatInstanceMessaging.upsertMessage}. Receives the
 * message currently stored under the target ID (or `undefined` when no message with that
 * ID is in the store) and returns the {@link MessageResponse} that should replace it. May
 * be synchronous or asynchronous.
 *
 * @param previous The message currently stored under the target id, or `undefined` on the
 *   first upsert of a new id.
 * @returns The {@link MessageResponse} to store, optionally as a Promise.
 * @category Messaging
 * @category SDK
 */
export type UpsertMessageUpdater = (
  previous: MessageResponse | undefined
) => Promise<MessageResponse> | MessageResponse;

/**
 * Reasons why a message request was cancelled via the abort signal.
 *
 * @category Messaging
 */
export enum CancellationReason {
  /**
   * User clicked the "stop streaming" button during message streaming.
   */
  STOP_STREAMING = 'Stop streaming',

  /**
   * User restarted or cleared the conversation.
   */
  CONVERSATION_RESTARTED = 'Conversation restarted',

  /**
   * Message request exceeded the configured timeout duration.
   *
   * @deprecated Unchanged on 1.x. Removed in 2.0.0, where the chat no longer times out a request. Time the request in
   * your {@link PublicConfigMessaging.customSendMessage} instead.
   */
  TIMEOUT = 'Request timeout',

  /**
   * The chat was removed from the page. Its saved session stays, so the next chat on the page can pick the
   * conversation up again. Don't treat this reason as the end of the conversation on your server.
   */
  CHAT_REMOVED = 'Chat removed',

  /**
   * You marked the turn failed with {@link ChatInstanceMessaging.failTurn} while it was still
   * running.
   */
  TURN_FAILED = 'Turn failed',
}

/**
 * Messaging actions for a chat instance. It has every messaging action a conversation with no
 * interface has, plus the two older methods that write assistant messages:
 * {@link ChatInstanceMessaging.addMessage} and {@link ChatInstanceMessaging.addMessageChunk}.
 *
 * @category Messaging
 */
export interface ChatInstanceMessaging extends ChatSDKInstanceMessaging {
  /**
   * Instructs the widget to process the given message as an incoming message received from the assistant. This will
   * fire a "pre:receive" event immediately and a "receive" event after the event has been processed by the widget.
   *
   * This is the legacy way to add a message. It's fully supported and not deprecated, and there are no plans to
   * remove it. For new work, especially more complex UI that updates a message after it renders, use
   * {@link ChatInstanceMessaging.upsertMessage}. Nothing stops you from mixing the two flows, but it isn't
   * recommended or fully tested.
   *
   * The chat writes its defaults onto the message you pass, including a generated `id` when it has none, and then
   * freezes it, so don't change the object afterward. If the message is already frozen, the chat copies it first and
   * stores the copy.
   *
   * It fires `pre:receive` before it stores the message. If a handler sets `cancel`, the promise resolves and the
   * message isn't added. If a handler throws or rejects, the promise rejects with that handler's own error, and the
   * message isn't added. A handler that changes the message's `id` or `request_id` rejects the call with a
   * `TypeError`. The chat fires `receive` once the message is stored, and doesn't wait for its handlers.
   *
   * @param message A {@link MessageResponse} object.
   */
  addMessage: (message: MessageResponse) => Promise<void>;

  /**
   * Adds a streaming message chunk to the chat widget.
   *
   * This is the legacy way to stream a message. It's fully supported and not deprecated, and there are no plans to
   * remove it. For new work, especially more complex UI, use {@link ChatInstanceMessaging.upsertMessage}. You build
   * up the message in your app and apply each update with one call, instead of matching the {@link StreamChunk}
   * shapes. Nothing stops you from mixing the two flows, but it isn't recommended or fully tested.
   *
   * A chunk stream whose `customSendMessage` throws, or that is canceled before a
   * `final_response` chunk arrives, has `streamingState.isDone` settled to `true` on the
   * items streamed so far. If you just stop calling `addMessageChunk`, `streamingState.isDone`
   * stays `false`. To settle a stream, send its `final_response` chunk. To end it early, call
   * {@link ChatInstanceMessaging.stop}. If the stream breaks, reject the `customSendMessage`
   * promise, or call {@link ChatInstanceMessaging.failTurn} once that promise has resolved.
   * A restart of the conversation also settles it.
   */
  addMessageChunk: (chunk: StreamChunk) => Promise<void>;

  /**
   * Removes the messages with the given IDs from the chat view.
   */
  removeMessages: (messageIDs: string[]) => Promise<void>;

  /**
   * Changes a message the user already sent, in place. Use it when your server flags something in the
   * message after it was sent, such as a card number, and you want the conversation to show and keep
   * a cleaned copy instead.
   *
   * It changes the stored {@link MessageRequest} with that ID and the bubble that shows it. Only
   * `input.text` and `input.display_content` can change. Set `display_content` to `null` to remove it.
   *
   * The bubble shows `history.label` when the message has one, as a button click does, else
   * `display_content` when the message has it, else `text`. A message typed in the chat's input
   * carries `display_content`, so an edit that changes only `text` changes what is stored and sent but
   * not what the bubble shows. To change what a typed message shows, include `display_content`, or set
   * it to `null` so the bubble shows `text`. This call can't change a label, so a button click's bubble
   * keeps showing its label.
   *
   * Nothing else changes. It doesn't call {@link PublicConfigMessaging.customSendMessage}, fires no
   * `pre:send`, `send`, or other message event, and announces nothing to screen readers. Code that
   * watches {@link ChatInstance.state} sees the changed message, as it does any change to the
   * conversation. The responses that follow the message stay as they are, so their buttons and other
   * controls still work.
   *
   * A message still waiting to go out, or one whose turn is running, can be changed too. If
   * `customSendMessage` hasn't received the message yet, it receives the changed one. A `pre:send`
   * handler that runs after the change sees it.
   *
   * It changes the chat's own copy only. If you store the conversation for
   * {@link PublicConfigMessaging.customLoadHistory}, update your copy too.
   *
   * @experimental
   *
   * @param requestID The ID of the message the user sent.
   * @param edit The fields to change. A field you leave out keeps its value.
   * @param edit.input The changes to the message's input.
   * @param edit.input.text The text that is stored and sent, and that the bubble shows when the
   *   message has no `display_content` or label.
   * @param edit.input.display_content The formatted copy the bubble shows. Set it to `null` to remove
   *   it, so the bubble shows `text`.
   * @returns Resolves once the change is made. Rejects with a `TypeError`, changing nothing, when
   *   `requestID` isn't the ID of a message the user sent to the assistant in this conversation, or
   *   when `edit` holds any other field.
   *
   * @example Redact a card number after your server flags it
   * ```ts
   * import type { ChatInstance, CustomSendMessageOptions, MessageRequest } from "@carbon/ai-chat";
   *
   * async function customSendMessage(
   *   request: MessageRequest,
   *   options: CustomSendMessageOptions,
   *   instance: ChatInstance,
   * ) {
   *   // checkForSecrets and askAssistant stand in for your own server calls.
   *   const check = await checkForSecrets(request.input.text, options.signal);
   *   if (check.redactedText) {
   *     // check.redactedText => "My card is [REDACTED_CREDIT_CARD]"
   *     await instance.messaging.updateRequest(request.id, {
   *       input: { text: check.redactedText, display_content: null },
   *     });
   *   }
   *   const response = await askAssistant(request.id, options.signal);
   *   await instance.messaging.addMessage(response);
   * }
   * ```
   */
  updateRequest: (
    requestID: string,
    edit: {
      input?: { text?: string; display_content?: JSONContent | null };
    }
  ) => Promise<void>;

  /**
   * Clears the current conversation: removes every message and cancels any outstanding messages. Unlike
   * {@link ChatInstanceMessaging.restartConversation}, it fires no restart events, sends no new welcome request, and
   * leaves a conversation with a human agent alone. Like a restart, it resets an open workspace without calling
   * its close handlers or firing `workspace:pre:close` and `workspace:close`. It cancels each file upload still in
   * progress: the upload's abort signal fires and its attachment leaves the input. It also clears loading indicators
   * unless you have
   * set {@link PublicConfigMessaging.messageLoadingIndicatorTimeoutSecs} to 0. A clear before the chat's first open
   * leaves loading to that open, which calls {@link PublicConfigMessaging.customLoadHistory}, sends the welcome, and
   * fires {@link BusEventType.CHAT_READY} as usual.
   */
  clearConversation: () => Promise<void>;

  /**
   * Inserts the given messages into the chat window as part of the chat history. This fires
   * {@link BusEventType.HISTORY_PRE_LOAD}, where handlers can edit the messages or cancel, then
   * {@link BusEventType.HISTORY_LOAD} once the messages are in the conversation. These messages fire no
   * "pre:receive" or "receive" events.
   *
   * The chat writes its defaults onto each item's message, including a generated `id` when it has none. If a
   * message is already frozen, the chat copies it first.
   *
   * Resolves with nothing added when a `history:pre:load` handler cancels. Rejects with the value a handler throws,
   * or with a `TypeError` when a handler changes a message's `id`.
   */
  insertHistory: (messages: HistoryItem[]) => Promise<void>;

  /**
   * Restarts the conversation with the assistant. This does not make any changes to a conversation with a human agent.
   * This will clear all the current assistant messages from the main assistant view and cancel any outstanding
   * messages. It will also clear any loading indicators UNLESS you have set
   * {@link PublicConfigMessaging.messageLoadingIndicatorTimeoutSecs} to 0. It also cancels each file upload still in
   * progress: the upload's abort signal fires and its attachment leaves the input. It resets an open workspace
   * without calling its close handlers or firing `workspace:pre:close` and `workspace:close`.
   *
   * If the main window is open and {@link PublicConfigMessaging.skipWelcome} isn't set, the chat then sends a new
   * welcome request, and the promise resolves only after {@link PublicConfigMessaging.customSendMessage} finishes with
   * that request. It sends no welcome request when {@link HomeScreenConfig.isOn} is set (it opens the home screen
   * instead) or when the user has a conversation with a human agent, now or earlier in the session.
   *
   * It fires `pre:restartConversation` first. If a handler sets `cancel`, the promise resolves and the conversation
   * stays as it was. If a handler throws or rejects, the promise rejects with that handler's own error, and the
   * conversation stays as it was. Once every handler accepts, the restart can't be stopped. The chat fires
   * `restartConversation` once the old conversation is cleared, and doesn't wait for its handlers before it loads the
   * new one. Work that must finish before the reload belongs in `pre:restartConversation`.
   */
  restartConversation: () => Promise<void>;
}

/**
 * Options for calling the addMessage method.
 *
 * @category Messaging
 */
export interface AddMessageOptions {
  /**
   * Indicates if the message should be treated as a new welcome message (as opposed to an existing one loaded from
   * history).
   */
  isLatestWelcomeNode?: boolean;
}

/**
 * @category Messaging
 * @category SDK
 */
export interface CustomSendMessageOptions {
  /**
   * A signal to let customSendMessage to cancel a request if it has exceeded Carbon AI Chat's timeout.
   */
  signal: AbortSignal;

  /**
   * If the message was sent with "silent" set to true to not be displayed in the conversation history.
   */
  silent: boolean;

  /**
   * The {@link BusEventSend} event that triggered this send. Use its `source`
   * field to distinguish which UI surface the user typed from:
   *
   * - {@link MessageSendSource.HOME_SCREEN_INPUT} — the prompt line on the home
   *   screen (the chat has not yet left the home screen).
   * - {@link MessageSendSource.MESSAGE_INPUT} — the prompt line on the message
   *   list (the user is already in an active conversation).
   * - {@link MessageSendSource.HOME_SCREEN_STARTER} — a starter button on the
   *   home screen.
   * - {@link MessageSendSource.OPTION_BUTTON} / {@link MessageSendSource.OPTION_DROP_DOWN}
   *   — an option-response control.
   * - {@link MessageSendSource.POST_BACK_BUTTON} — a post-back button in a
   *   response.
   * - {@link MessageSendSource.DATE_PICKER} — a date-picker response. Deprecated, and removed in
   *   2.0.0 with the date response type.
   * - {@link MessageSendSource.INSTANCE_SEND} — a programmatic call to
   *   {@link ChatInstanceMessaging.send}, or to the deprecated {@link ChatInstance.send}.
   * - {@link MessageSendSource.WELCOME_REQUEST} — the internally generated
   *   welcome request fired during hydration.
   *
   * `busEventSend` is `undefined` when the send does not originate from the
   * event bus (for example, when called directly by internal plumbing).
   */
  busEventSend?: BusEventSend;
}
