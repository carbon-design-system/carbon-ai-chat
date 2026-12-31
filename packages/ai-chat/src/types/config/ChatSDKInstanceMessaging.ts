/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { SendOptions } from '../instance/ChatInstance';
import type { HistoryItem } from '../messaging/History';
import type { MessageRequest } from '../messaging/Messages';
import type { MessageState, UpsertMessageUpdater } from './MessagingConfig';

/**
 * Messaging actions for a conversation with no interface. {@link ChatInstanceMessaging} extends it,
 * so a prebuilt chat has all of these too.
 *
 * {@link ChatInstanceMessaging.upsertMessage} writes every assistant message, streamed or not.
 * The older {@link ChatInstanceMessaging.addMessage} and {@link ChatInstanceMessaging.addMessageChunk}
 * stay on {@link ChatInstanceMessaging}.
 *
 * @category SDK
 */
export interface ChatSDKInstanceMessaging {
  /**
   * Sends a message to the assistant. First it fires `pre:send`, before the message shows or does
   * anything else. Once every `pre:send` handler accepts, the chat shows the message and queues it.
   * When the message leaves the queue, the chat fires `send` and calls
   * {@link PublicConfigMessaging.customSendMessage}. Messages sent while another turn runs wait in
   * the queue and go out in order. The chat doesn't wait for `send` handlers.
   *
   * In the prebuilt chat, sends during a human agent conversation still call
   * {@link PublicConfigMessaging.customSendMessage}. Only what the user types in the chat's input
   * reaches the service desk.
   *
   * An event message, with `input.message_type` set to {@link MessageInputType.EVENT}, fires the same
   * events. It has no message timeout, so it settles only when `customSendMessage` does, or a stop or
   * `failTurn` ends it. In the prebuilt chat it never shows and starts no loading indicator. If it
   * fails, the chat shows and announces nothing: the send rejects, and `onError` gets a
   * `MESSAGE_COMMUNICATION` error.
   *
   * If a send starts loading the prebuilt chat, it waits for the load, and sends made during the
   * load queue behind it. The chat doesn't wait for `chat:ready` handlers.
   *
   * **When the promise resolves:**
   * - When `customSendMessage` resolves and the chat records the turn as sent. It doesn't wait
   *   for a reply: a response that's still streaming keeps streaming after the promise resolves.
   *   To react to the assistant's messages, listen for the `receive` event.
   * - When the turn is stopped or canceled before it finishes, or when the conversation restarts
   *   while the message waits in the queue or runs.
   * - When a `pre:send` handler sets `cancel`, or the conversation restarts while the handlers run.
   *   Nothing shows, the chat doesn't start loading, and `customSendMessage` isn't called. A
   *   canceled send clears the typed text; attachments stay.
   *
   * **When the promise rejects:**
   * - When `customSendMessage` throws or rejects, the turn times out
   *   ({@link PublicConfigMessaging.messageTimeoutSecs}), or you mark the turn failed with
   *   {@link ChatInstanceMessaging.failTurn} before `customSendMessage` resolves. The
   *   conversation's `status` becomes `'error'`.
   * - When a `pre:send` handler throws or rejects. The promise rejects with that handler's own
   *   error. Nothing shows, `customSendMessage` isn't called, and `status` doesn't change. The
   *   welcome request is the exception: its failure fails the load, so `onError` gets a
   *   `HYDRATION` error and `status` becomes `'error'`.
   * - With a `TypeError`, when a `pre:send` handler changes the message's `id`. Nothing shows.
   * - In read-only mode, or while a file upload is still running. In these cases the message isn't
   *   sent and `pre:send` doesn't fire. `state.get().hasInFlightUploads` is `true` while an upload
   *   runs. Files that finished uploading, in `state.get().pendingUploads`, go out with the message.
   *   An upload that starts while `pre:send` handlers run, or while a send waits for the chat to
   *   load, also rejects that send; the input gets its files and data back.
   * - When the input holds more files than {@link UploadConfig.maxFiles}, which can happen once a
   *   rejected send gives its files back. The message isn't sent and `pre:send` doesn't fire.
   *   Remove files first with {@link ChatInstanceMessaging.removeFile}, using the IDs in
   *   `state.get().pendingUploads`. The prebuilt chat shows an error and disables its send button
   *   until enough files are removed.
   *
   * It never throws: every failure comes back as a rejected promise.
   *
   * @param message The message to send: its text, or a full {@link MessageRequest}.
   * @param options Options for this message, such as sending it without showing it.
   *
   * @example Send a message and wait for the turn
   * ```ts
   * await instance.messaging.send("What is the weather today?");
   * // customSendMessage has resolved. Replies arrive through the receive event.
   * ```
   *
   * @example Send a message the conversation doesn't show
   * ```ts
   * await instance.messaging.send("Resync context", { silent: true });
   * ```
   *
   * @example Handle a failed send
   * ```ts
   * try {
   *   await instance.messaging.send({ input: { text: "Book a table for two" } });
   * } catch (error) {
   *   // The send failed, timed out, or the chat is read-only.
   *   console.error(error);
   * }
   * ```
   */
  send: (
    message: MessageRequest | string,
    options?: SendOptions
  ) => Promise<void>;

  /**
   * Stops the active turn, the way the chat's Stop button does. It fires the `stopStreaming`
   * event, then aborts the turn's `customSendMessage` signal with
   * {@link CancellationReason.STOP_STREAMING}.
   *
   * A turn is active from the time a message is sent until its response stops streaming, which
   * you usually see as `state.get().status` being `'submitted'` or `'streaming'`. A stop works on
   * any active turn, even one whose stream isn't marked cancellable. Messages to a human agent
   * aren't turns, so a stop leaves them alone.
   *
   * The stop settles the turn at once: `status` returns to `'ready'`, and the stopped turn's
   * {@link ChatInstanceMessaging.send} promise resolves. Content already streamed stays in the
   * conversation. Chunks that arrive for the stopped turn afterward are dropped. An
   * `upsertMessage` call still writes, because it's your own write, but it doesn't make the turn
   * active again. Queued messages still go out.
   *
   * Resolves once the abort signal is delivered, without waiting for your `customSendMessage`
   * to return. With no active turn, it resolves at once, fires no event, and changes nothing.
   * Calls made while a stop is running share it, so the turn is stopped once. It never rejects:
   * if a `stopStreaming` handler throws, the error is logged and the turn still stops. The chat
   * doesn't wait for `stopStreaming` handlers. If one ends the turn or restarts the conversation
   * before it returns, nothing more is stopped.
   *
   * @example Stop the response from your own button
   * ```ts
   * stopButton.addEventListener("click", () => {
   *   instance.messaging.stop();
   * });
   * ```
   *
   * @example Show your Stop button only while a turn can be stopped
   * ```ts
   * instance.state.select(
   *   (state) => state.status === "submitted" || state.status === "streaming",
   *   (canStop) => {
   *     stopButton.hidden = !canStop;
   *   },
   * );
   * ```
   */
  stop: () => Promise<void>;

  /**
   * Marks a turn failed. Call it when your stream dies after `customSendMessage` resolved, so the
   * reply would otherwise just stop. `state.get().status` becomes `'error'`, and `state.get().error`
   * names the turn's request in `messageID`.
   *
   * With no `messageID`, it fails the active turn, else the last one. A turn is active from the time
   * its message is sent until its response stops streaming. Pass `messageID` to name the turn by
   * its request or by any of its responses. A response you stream without a `request_id` counts as
   * part of the last turn. It fails assistant turns only.
   *
   * **On a turn that's still running:** it aborts the turn's `customSendMessage` signal with
   * {@link CancellationReason.TURN_FAILED}. If that turn's {@link ChatInstanceMessaging.send}
   * promise hasn't settled, it rejects with the error message. Chunks that arrive for the turn
   * afterward are dropped. An `upsertMessage` call still writes, because it's your own write, but
   * `status` stays `'error'`. A resolve that comes later from your `customSendMessage` is ignored.
   * Queued messages still go out. It fires no `stopStreaming` event and adds no "Request canceled"
   * message.
   *
   * **What the prebuilt chat shows:** each response still streaming keeps its content and shows an
   * inline error. A turn with no response marks the sent message as failed, as a failed send does.
   * Screen readers hear the same announcement as for a send that fails.
   *
   * It doesn't call {@link PublicConfig.onError}, because you made the call. Calling it again on
   * the failed turn replaces `state.get().error` without announcing again. The next send, a restart,
   * or {@link ChatInstanceMessaging.clearError} clears the error.
   *
   * Resolves once the abort is delivered and the state is updated. Rejects when `messageID` names no
   * message, or a turn other than the active or last one, when the turn is with a human agent, or
   * when the conversation has no turn.
   *
   * @param options The turn to fail, and the error to show in `state.get().error`.
   *
   * @example Fail the turn when your stream breaks
   * ```ts
   * async function customSendMessage(request, { signal }, instance) {
   *   const stream = openStream(request, signal);
   *   stream.on("error", (error) => {
   *     // Name the turn: a later message may have started by the time the stream breaks.
   *     instance.messaging.failTurn({
   *       messageID: request.id,
   *       error: { message: "The response stream closed early.", otherData: error },
   *     });
   *   });
   * }
   * ```
   */
  failTurn: (options?: FailTurnOptions) => Promise<void>;

  /**
   * Clears the error behind `status: 'error'`. `state.get().status` goes back to what the
   * conversation is doing, and `state.get().error` becomes `null`. The failed turn stays in the
   * conversation, with its failure marks.
   *
   * It clears an error the chat found, too, such as a failed send. It does nothing when there's no
   * error. It never closes the prebuilt chat's error panel for a catastrophic error.
   *
   * @example Let the user dismiss the error
   * ```ts
   * dismissButton.addEventListener("click", () => {
   *   instance.messaging.clearError();
   * });
   * ```
   */
  clearError: () => void;

  /**
   * Attaches a file to the next message, through the same steps the prebuilt input uses. It checks
   * {@link UploadConfig.accept}, `maxFileSizeBytes`, and `maxFiles`, then calls your
   * {@link UploadConfig.onFileUpload}. The prebuilt chat's `upload.isOn` setting doesn't
   * gate it. During a human agent conversation, it checks the service desk's limits instead and
   * hands the file to the desk, which receives it with the next message.
   *
   * Resolves with the file's ID once the upload starts (or, for a service desk, once the file is
   * staged), so you can pass the ID to
   * {@link ChatInstanceMessaging.removeFile} while it runs. Progress and failure show in
   * `state.get().pendingUploads`. Rejects when a file breaks a limit, when there's no
   * `onFileUpload` (or, during a human agent conversation, when the desk doesn't take files), or
   * after the chat was removed.
   *
   * @param file The file to attach.
   *
   * @example Attach a file from your own control
   * ```ts
   * fileInput.addEventListener("change", async () => {
   *   for (const file of fileInput.files) {
   *     try {
   *       await instance.messaging.addFile(file);
   *     } catch (error) {
   *       showError(error.message);
   *     }
   *   }
   * });
   * ```
   */
  addFile: (file: File) => Promise<{ id: string }>;

  /**
   * Takes a file out of the next message. A file still uploading has its upload aborted. An unknown
   * ID does nothing.
   *
   * @param id The ID {@link ChatInstanceMessaging.addFile} resolved with.
   */
  removeFile: (id: string) => void;

  /**
   * Inserts or updates a single message identified by `messageID`. The `updater` receives
   * the {@link MessageResponse} currently stored under `messageID` (or `undefined` when no
   * message with that ID exists) and returns the message that should replace it.
   *
   * This is the recommended way to add messages for new work, especially more complex UI. One
   * method covers inserting, streaming, correcting, and regenerating a message.
   * {@link ChatInstanceMessaging.addMessage} and {@link ChatInstanceMessaging.addMessageChunk}
   * remain fully supported as the legacy flow, and there are no plans to remove them. Nothing
   * stops you from mixing the two flows, but it isn't recommended or fully tested.
   *
   * Calls targeting the same `messageID` are serialized — each call awaits the previous
   * call for that ID before running. Calls targeting different `messageID`s run
   * independently.
   *
   * The `state` argument describes the {@link MessageState} the chat records for this
   * message after the upsert completes; it is applied uniformly to every item in the
   * returned message. Carbon AI Chat fires {@link BusEventType.PRE_RECEIVE} and
   * {@link BusEventType.RECEIVE} exactly when this call transitions the message into
   * {@link MessageState.COMPLETE} from any other state, including the case where the
   * message did not previously exist. STREAMING-to-STREAMING and COMPLETE-to-COMPLETE
   * upserts do not fire these events.
   *
   * After the user stops a request, a STREAMING upsert of its response still updates the
   * message, but the stop button doesn't show again.
   *
   * If the returned message has no `id`, Carbon AI Chat assigns `messageID`. The
   * cancellation contract for outbound messages is unchanged — see
   * {@link CustomSendMessageOptions}.
   *
   * @param messageID The stable identifier the chat uses to track this message across
   *   subsequent upserts.
   * @param state The {@link MessageState} to record for this message once the updater
   *   resolves.
   * @param updater Function that produces the {@link MessageResponse} to store.
   * @throws `TypeError` when `messageID` is the ID of a request, or when the updater
   *   returns `null`/`undefined`, a message whose `id` differs from `messageID`, or a
   *   non-assistant message (a request or a human-agent message). These cases reject
   *   before any event fires, and store nothing. A {@link BusEventType.PRE_RECEIVE}
   *   handler that changes the message's `id` or `request_id` also rejects the call with a
   *   `TypeError`, and the message isn't stored.
   *
   *   When a `pre:receive` handler sets `cancel`, the call resolves and the message isn't
   *   stored. When one throws or rejects, the call rejects with that handler's own error, and
   *   the message isn't stored. Either way, a reply that was streaming under `messageID` leaves
   *   the conversation, and `receive` doesn't fire. The chat doesn't wait for `receive`
   *   handlers, and their edits change nothing stored.
   * @remarks A STREAMING sequence whose host simply stops calling `upsertMessage` without
   *   sending a terminal COMPLETE or ERROR write will leave `streamingState.isDone` as
   *   `false` indefinitely. To settle it, write the message with {@link MessageState.COMPLETE}
   *   or {@link MessageState.ERROR}. You can also call {@link ChatInstanceMessaging.stop} or
   *   {@link ChatInstanceMessaging.failTurn}, or restart the conversation.
   *
   * @example Insert a complete message
   * ```ts
   * await instance.messaging.upsertMessage('welcome', MessageState.COMPLETE, () => ({
   *   id: 'welcome',
   *   output: {
   *     generic: [{ response_type: MessageResponseTypes.TEXT, text: 'Hi! How can I help?' }],
   *   },
   * }));
   * // The message shows, and the chat fires pre:receive and receive once.
   * ```
   *
   * @example Stream a reply, then complete it
   * ```ts
   * // Inside customSendMessage(request, options, instance).
   * // streamAnswer stands in for your own async iterable of text pieces.
   * const messageID = `${request.id}-reply`;
   * const toMessage = (text: string): MessageResponse => ({
   *   id: messageID,
   *   request_id: request.id,
   *   output: {
   *     generic: [
   *       { response_type: MessageResponseTypes.TEXT, text, streaming_metadata: { id: 'answer' } },
   *     ],
   *   },
   * });
   *
   * let text = '';
   * for await (const piece of streamAnswer(request)) {
   *   text += piece;
   *   await instance.messaging.upsertMessage(messageID, MessageState.STREAMING, () => toMessage(text));
   * }
   * await instance.messaging.upsertMessage(messageID, MessageState.COMPLETE, () => toMessage(text));
   * // receive fires once, on the final call.
   * ```
   */
  upsertMessage: (
    messageID: string,
    state: MessageState,
    updater: UpsertMessageUpdater
  ) => Promise<void>;

  /**
   * Removes the messages with the given IDs from the conversation.
   */
  removeMessages: (messageIDs: string[]) => Promise<void>;

  /**
   * Clears the current conversation without starting a new one, so no welcome message or history is
   * loaded.
   */
  clearConversation: () => Promise<void>;

  /**
   * Inserts the given messages into the conversation as history. Fires
   * {@link BusEventType.HISTORY_PRE_LOAD}, where handlers can edit the messages or cancel, then
   * {@link BusEventType.HISTORY_LOAD} once the messages are in the conversation. These messages fire
   * no `pre:receive` or `receive` events.
   *
   * The chat writes its defaults onto each item's message, including a generated `id` when it has
   * none. If a message is already frozen, the chat copies it first.
   *
   * Resolves with nothing added when a `history:pre:load` handler cancels. Rejects with the value a
   * handler throws, or with a `TypeError` when a handler changes a message's `id`.
   */
  insertHistory: (messages: HistoryItem[]) => Promise<void>;

  /**
   * Restarts the conversation with the assistant. Clears the current assistant messages, cancels any
   * outstanding messages, and clears the assistant session, so the next message starts a new one. A
   * conversation with a human agent is unchanged.
   *
   * In a prebuilt chat, if the main window is open and {@link PublicConfigMessaging.skipWelcome}
   * is not set, the chat sends a new welcome request. The promise resolves after
   * {@link PublicConfigMessaging.customSendMessage} finishes with that request. It sends no welcome
   * request when {@link HomeScreenConfig.isOn} is set, or when the user has a conversation with a human
   * agent, now or earlier in the session.
   *
   * It fires `pre:restartConversation` first. If a handler sets `cancel`, the promise resolves and
   * the conversation stays as it was. If a handler throws or rejects, the promise rejects with that
   * handler's own error, and the conversation stays as it was. Once every handler accepts, the
   * restart can't be stopped. The chat fires `restartConversation` once the old conversation is
   * cleared, and doesn't wait for its handlers before it loads the new one. Work that must finish
   * before the reload belongs in `pre:restartConversation`.
   */
  restartConversation: () => Promise<void>;
}

/**
 * Options for {@link ChatInstanceMessaging.failTurn}.
 *
 * @category Messaging
 * @category SDK
 */
export interface FailTurnOptions {
  /**
   * The turn to fail: its request's ID, or the ID of any of its responses. Leave it out to fail
   * the active turn, else the last one.
   */
  messageID?: string;

  /**
   * What `state.get().error` shows. Its `errorType` is always
   * {@link OnErrorType.MESSAGE_COMMUNICATION}, and its `messageID` is the turn's request ID.
   */
  error?: {
    /** Shown as `state.get().error.message`. Defaults to a general message. */
    message?: string;
    /** Shown as `state.get().error.otherData`, by reference, so it can be a live `Error`. */
    otherData?: unknown;
  };
}
