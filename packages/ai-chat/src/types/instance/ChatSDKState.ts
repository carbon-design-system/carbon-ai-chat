/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { PersistedHumanAgentState } from '../state/PersistedHumanAgentState';
import type {
  GenericItem,
  Message,
  StructuredData,
} from '../messaging/Messages';
import type { ErrorData } from '../config/ChatSDKErrorData';
import type {
  AgentAvailability,
  HumanAgentsOnlineStatus,
  ServiceDeskCapabilities,
} from '../config/ServiceDeskConfig';

/**
 * The current phase of conversation work, exposed as `status` on {@link PublicChatState}.
 *
 * - `loading`: the chat itself is loading history and the welcome. Calls to
 *   {@link ChatInstance.updateIsChatLoadingCounter} don't set it.
 * - `submitted`: a send is waiting for its first associated response.
 * - `streaming`: a response is active, or its sender is still pending after a response arrives.
 *   This includes the gap after the response completes and before the sender settles.
 * - `ready`: no send or response remains active.
 * - `error`: the conversation is in a failure state.
 *
 * Failure takes precedence over loading, and loading takes precedence over turn activity.
 * The failure behind `error` is in {@link ChatState.error}. An error status does not
 * guarantee a {@link PublicConfig.onError} call.
 *
 * @category Instance
 * @category SDK
 */
export type ConversationStatus =
  'ready' | 'loading' | 'submitted' | 'streaming' | 'error';

/**
 * A file on its way into the next message.
 *
 * @category SDK
 */
export interface PendingUpload {
  /** Made by the chat. {@link ChatInstanceMessaging.addFile} resolves with it, and `removeFile` takes it. */
  readonly id: string;

  /** The file that was added. */
  readonly file: File;

  /** Whether the file is still uploading, finished, or failed. */
  readonly status: 'uploading' | 'complete' | 'error';

  /** What your `onFileUpload` returned, once it resolved. */
  readonly contributedData?: StructuredData;

  /**
   * Why the file failed, when `status` is `'error'`: the message your `onFileUpload` threw, or, for
   * a file staged for a service desk, the message the desk reported.
   */
  readonly errorMessage?: string;
}

/**
 * One item the message list draws: a request, one item of a response, an item nested inside another
 * one, or a note. {@link ChatState.messageItems} lists them in the order the list shows them.
 *
 * Each entry is frozen. An entry that didn't change keeps its object from one snapshot to the next.
 *
 * @category SDK
 */
export interface MessageItem {
  /**
   * A stable ID for this item, built from its message's ID:
   *
   * - `<messageID>:s:<streamID>` when the item has a `streaming_metadata.id`;
   * - otherwise `<messageID>:i:<index>`, where the index is the item's position in `output.generic`, or
   *   `0` for a request. A second item of the same message with the same `streaming_metadata.id` also
   *   gets this form, so keep stream IDs unique within a message.
   *
   * An item nested in another one adds to its parent's ID: `<parentID>:i:<index>` for a carousel item
   * or a body item, `<parentID>:f:<index>` for a footer item, and `<parentID>:i:<row>.<column>.<index>`
   * for an item in a grid cell. A nested index is the child's position in its parent's raw source
   * array, including positions occupied by children the list doesn't draw.
   *
   * The same messages give the same IDs after a reload or a history replay, as long as the messages
   * have IDs. The chat gives a message without one a new ID each time it loads, so give your messages
   * IDs if you keep item IDs across reloads. If you reorder items that have no `streaming_metadata.id`
   * between upserts, give them one, or their IDs follow their position.
   *
   * Treat an ID as opaque: read it from this state rather than building it. Only the `:s:` form is tied
   * to the item itself. An `:i:` ID follows the item's position, so it can change when items move.
   */
  readonly id: string;

  /** The ID of the message in {@link ChatState.messages} this item belongs to. */
  readonly messageID: string;

  /**
   * What the item is:
   *
   * - `request`: what the user sent.
   * - `response`: an item of an assistant's or a human agent's response.
   * - `system`: a note, such as "Request cancelled" or a human agent joining or leaving. A response
   *   counts as a note when each of its items is a `system` or `inline_error` item, or a human agent
   *   status message. That includes a response you add yourself, so one made only of those items is a
   *   `system` entry too.
   */
  readonly kind: 'request' | 'response' | 'system';

  /** For an item nested in another one, such as a carousel item or a grid cell item, the parent's `id`. */
  readonly parentID?: string;

  /**
   * The item as the list draws it. While it streams, this is the content so far. For a request, it's a
   * `text` item with the text the user's message shows. As in `messages`, functions, classes, and other
   * values the chat can't copy pass through by reference, and the snapshot doesn't freeze them.
   * As in {@link ChatState.messages}, copied non-empty typed arrays remain mutable.
   */
  readonly item: Readonly<GenericItem>;

  /**
   * - `streaming`: more of the item is on its way.
   * - `complete`: the item is done.
   * - `error`: its request failed, its response failed while streaming, or the latest upsert used
   *   {@link MessageState.ERROR}.
   */
  readonly status: 'streaming' | 'complete' | 'error';

  /**
   * `history` when the item's message came from history, such as through `customLoadHistory` or
   * {@link ChatInstanceMessaging.insertHistory}, and `live` when it arrived in this conversation.
   */
  readonly origin: 'history' | 'live';

  /**
   * On a `connect_to_agent` item only: what the chat found when it got the item.
   */
  readonly humanAgent?: Readonly<{
    /**
     * Whether agents were online when the chat checked. `null` means it checked and got no answer.
     */
    onlineStatus?: HumanAgentsOnlineStatus | null;

    /** `true` when no service desk was set up. */
    noServiceDesk?: boolean;
  }>;
}

/**
 * Current connection state of the human agent experience.
 *
 * @category Instance
 * @category SDK
 */
export type PublicChatHumanAgentState = Readonly<
  PersistedHumanAgentState & {
    /** Indicates if Carbon AI Chat is attempting to connect to an agent. */
    isConnecting: boolean;

    /**
     * `true` from the moment the user accepts a service desk's request to share their screen until
     * the share ends: the service desk ends it, the user clicks the prebuilt chat's "stop sharing"
     * button, you call {@link ChatInstanceServiceDeskActions.stopScreenShare}, or the conversation
     * with the agent ends. It's never saved, so a reload starts it as `false`. A chat that was
     * removed keeps its last state, so it can still read `true`.
     *
     * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
     */
    isScreenSharing?: boolean;

    /**
     * `true` while the chat reconnects to an agent conversation saved from an earlier session, when
     * the service desk supports reconnecting. It ends once the desk reconnects, or the reconnect
     * fails.
     *
     * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
     */
    isReconnecting?: boolean;

    /**
     * `true` while the service desk reports that the agent is typing.
     *
     * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
     */
    isTyping?: boolean;

    /**
     * While the chat connects to an agent, what the service desk last reported about the wait, such
     * as a position in the queue. It's `null` before the desk reports any, and whenever the chat
     * isn't connecting.
     *
     * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
     */
    availability?: AgentAvailability | null;

    /**
     * `true` while files sent to the agent are still uploading to the service desk.
     *
     * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
     */
    isUploadingFile?: boolean;

    /**
     * What the service desk accepts from the user, as it last reported through
     * {@link ServiceDeskCallback.updateCapabilities}. These limits apply while the conversation is routed to
     * the agent, and {@link ChatInstanceMessaging.addFile} checks them then. With no service desk,
     * or before the desk reports any, `allowFileUploads` is `false` and `allowedFileUploadTypes` is
     * `''`, which accepts any type.
     */
    capabilities: Readonly<ServiceDeskCapabilities>;
  }
>;

/**
 * The state a conversation has with no interface: its messages, how the current turn is going,
 * and the human agent connection. {@link PublicChatState} extends it with the state the prebuilt
 * chat keeps for its views, input, and panels.
 *
 * In the prebuilt chat, read it through {@link ChatInstance.state}.
 *
 * @category SDK
 */
export interface ChatState {
  /**
   * Conversation messages, oldest first, or `[]` when empty. Partial
   * streaming content is included as it arrives. The array and its message
   * containers are frozen snapshots, and internal UI state is omitted.
   * Non-empty typed-array copies remain mutable.
   * Functions, classes, and other values the chat can't copy are the host's
   * own objects. They pass through by reference, and the snapshot doesn't
   * freeze them.
   */
  readonly messages: readonly Readonly<Message>[];

  /**
   * One entry per item the message list draws, in the order it shows them, with items nested in
   * another one right after it. Each entry's `messageID` is in `messages`. Silent requests, pauses, and
   * items marked `user_defined.silent` aren't listed, whether they arrive live or through history.
   * It changes in the same update as `messages`. The array and its entries
   * are frozen, and the array keeps its object until an entry changes. See {@link MessageItem}.
   *
   * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
   */
  readonly messageItems?: readonly Readonly<MessageItem>[];

  /** The current conversation phase. See {@link ConversationStatus} for each value and its precedence. */
  readonly status: ConversationStatus;

  /**
   * The failure behind a `status` of `error`, or `null` when there is none. It's set and cleared
   * together with `status`. A send that fails or times out, a failed history load, a streamed
   * response the chat can't process, or {@link ChatInstanceMessaging.failTurn} sets it. The next
   * send, a restart, a history load, or {@link ChatInstanceMessaging.clearError} clears it, and
   * so does a human agent's send that the service desk confirms late.
   *
   * It has the same fields as the object {@link PublicConfig.onError} gets for that failure,
   * with `messageID` naming the failed request when the error belongs to a turn. A failure the
   * chat doesn't report to `onError`, such as a human agent's send timing out or a turn you fail
   * with `failTurn`, still sets it.
   * The object is frozen, but `otherData` keeps its reference, so it can be a live `Error`.
   *
   * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
   */
  readonly error?: Readonly<ErrorData> | null;

  /**
   * Files attached to the next message, in the order they were added. Each entry shows its upload
   * status. {@link ChatInstanceMessaging.addFile} adds one, and
   * {@link ChatInstanceMessaging.removeFile} takes one out. The next send carries them, then the
   * list empties. During a human agent conversation it lists the files for the service desk, which
   * transfers them when the message is sent; until then they show as `'complete'`. An assistant
   * upload still running when an agent connects isn't listed during that conversation. It finishes
   * in the assistant input, and shows again once the agent conversation ends. A restart keeps
   * them, as it keeps the prebuilt input's attachments.
   *
   * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
   */
  readonly pendingUploads?: readonly PendingUpload[];

  /**
   * `true` while any file in `pendingUploads` is still uploading. Like `pendingUploads`, it
   * reads the input the next message goes from, so an assistant upload doesn't count while an
   * agent is connected.
   * {@link ChatInstanceMessaging.send} rejects while it's `true`.
   *
   * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
   */
  readonly hasInFlightUploads?: boolean;

  /**
   * `true` while {@link ChatInstanceMessaging.restartConversation} or
   * {@link ChatInstanceMessaging.clearConversation} clears the conversation, from when it begins
   * until it's done. It stays `false` when a {@link BusEventType.PRE_RESTART_CONVERSATION} handler
   * cancels a restart.
   *
   * Optional in 1.x so that objects typed as this state still compile; the chat always sets it.
   */
  readonly isRestarting?: boolean;

  /**
   * Whether sending is blocked. {@link ChatInstanceMessaging.send} rejects while it's `true`,
   * and the prebuilt input can't send. While the conversation is routed to a human agent, it's
   * `true` only while the service desk reports that it's disconnected; {@link PublicConfig.isReadonly}
   * doesn't apply then. Otherwise it's {@link PublicConfig.isReadonly}, unless the deprecated
   * `instance.updateInputIsDisabled()` overrides it in the prebuilt chat.
   */
  readonly isReadonly: boolean;

  /**
   * `true` once the chat has finished loading history and the welcome message. A failed load
   * counts as finished, and `status` is then `'error'`. It's `false` until the load ends.
   *
   * A restart sets it to `false` again until the new conversation's welcome loads; history itself
   * loads only once per chat. A clear leaves it `true` once the clear ends. With
   * `deferHistoryLoad`, it stays `false` until
   * {@link ChatInstanceMessaging.loadHistory} or a send loads history.
   */
  readonly isHistoryLoaded: boolean;

  /**
   * `true` while the current reply can be stopped and nobody has stopped it yet: a stream marked
   * cancellable is running, or, in the prebuilt chat with `messaging.showStopButtonImmediately`, a
   * send is waiting for its reply. It's `false` from the moment {@link ChatInstanceMessaging.stop}
   * or the prebuilt Stop button runs, while the stream is in a part marked not cancellable, and once
   * the turn ends.
   */
  readonly canStop: boolean;

  /**
   * `true` while the chat offers to stop the current reply: from the first chunk of a stream marked
   * cancellable, or, in the prebuilt chat with `messaging.showStopButtonImmediately`, from the send,
   * until the reply ends. It stays `true` while {@link ChatInstanceMessaging.stop} or the
   * prebuilt Stop button runs, and while the stream is in a part marked not cancellable;
   * {@link ChatState.canStop} is `false` then.
   * The prebuilt Stop button shows while it's `true` and is disabled while `canStop` is `false`.
   *
   * Without `showStopButtonImmediately`, a reply that never marks a stream cancellable leaves it
   * `false`. To tell whether any reply is in progress, read `status`.
   */
  readonly isReplyRunning: boolean;

  /**
   * Current human agent state.
   */
  readonly humanAgent: PublicChatHumanAgentState;

  /**
   * The message id of the currently active response. The "active response" is the latest response that has been
   * received or is expected. For instance, if you send another message the current activeResponseId will be set to
   * null until you get a new response back. This is meant to be used to disable any user inputs in a user_defined
   * response that you don't want active if its not a message you should be receiving inputs from.
   */
  readonly activeResponseId: string | null;
}

/**
 * Reads and observes immutable state snapshots of a conversation. `S` is the state there is to read:
 * a conversation with no interface reads {@link ChatState}, and {@link ChatInstance} reads the wider
 * {@link PublicChatState}.
 *
 * @typeParam S The state snapshot this reads.
 * @category SDK
 */
export interface ChatStateAccess<S extends ChatState = ChatState> {
  /**
   * Returns the current snapshot. The same object is returned until public state changes.
   *
   * @example Read the current messages
   * ```ts
   * const messages = instance.state.get().messages;
   * console.log(messages); // => the current public message list
   * ```
   */
  get(): S;

  /**
   * Calls a listener after public state changes. The returned function stops this subscription.
   *
   * @example Subscribe to state changes
   * ```ts
   * const unsubscribe = instance.state.subscribe(() => {
   *   console.log(instance.state.get().status);
   * });
   *
   * unsubscribe();
   * ```
   */
  subscribe(listener: () => void): () => void;

  /**
   * Calls a listener when the selected value changes. The comparison uses `Object.is` by default.
   * The listener is not called with the current value; read it with `state.get()`.
   *
   * @typeParam Selected The selected value.
   * @param selector Selects a value from the current public state.
   * @param listener Receives each changed selected value.
   * @param options Options for comparing selected values.
   * @param options.isEqual Returns `true` when two selected values are equal.
   * @returns A function that stops this selection.
   *
   * @example Observe the conversation status
   * ```ts
   * const unsubscribe = instance.state.select(
   *   (state) => state.status,
   *   (status) => console.log(status),
   * );
   *
   * unsubscribe();
   * ```
   */
  select<Selected>(
    selector: (state: S) => Selected,
    listener: (value: Selected) => void,
    options?: {
      /** Returns `true` when two selected values are equal. */
      isEqual?: (left: Selected, right: Selected) => boolean;
    }
  ): () => void;
}
