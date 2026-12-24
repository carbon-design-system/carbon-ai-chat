/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { SendWorkflow } from './SendWorkflow';
import { TerminationWorkflow } from './TerminationWorkflow';
import { MessageLoadingManager } from '../../utils/messageServiceUtils';
import { consoleError } from '../../utils/miscUtils';
import type { ConversationConfig } from '../../../types/state/ConversationState';
import { coordinateSend, type SendOrder } from './coordinateSend';
import type {
  LoadingDirection,
  MessagePresentationPort,
  StreamAnnouncementContent,
} from './presentationPort';
import type { MessageRequest } from '../../../types/messaging/Messages';
import type { MessageSendSource } from '../../../types/events/eventBusTypes';
import type {
  SendOptions,
  IncreaseOrDecrease,
} from '../../../types/instance/ChatInstance';
import type { ConversationStatus } from '../../../types/instance/ChatSDKState';
import actions from '../../store/actions';
import { selectActiveResponseID } from '../../store/selectors';
import type { ServiceManager } from '../ServiceManager';
import { RequestQueue } from './state/RequestQueue';
import type { RequestEdit } from './outbound/OutgoingMessageService';
import type { PendingMessageRequest } from './pendingRequestTypes';
import { IncomingWriteLifetime } from './IncomingWriteLifetime';
import { ConversationState } from './state/ConversationState';

import { coordinateUserDefinedResponseItems } from './coordinateMessageEvents';
import type { LocalMessageItem } from '../../../types/messaging/LocalMessageItem';
import type { Message } from '../../../types/messaging/Messages';
import type { MessageState } from '../../../types/config/MessagingConfig';

import * as messageEvents from './coordinateMessageEvents';
import type {
  GenericItem,
  MessageResponse,
  PartialOrCompleteItemChunk,
} from '../../../types/messaging/Messages';
import type { DeepPartial } from '../../../types/utilities/DeepPartial';
import type { AppStateMessages } from '../../../types/state/ChatMessagesState';

import { coordinateReasoningEvents } from './coordinateReasoningEvents';
import { HeadlessReasoningObserver } from './HeadlessReasoningObserver';

import { FullResponseWorkflow } from './FullResponseWorkflow';
import type { UpsertStamp } from './incomingWriteTypes';
import type { MessageWriteOptions } from '../../store/messageWriteTypes';
import type { UpsertMessageUpdater } from '../../../types/config/MessagingConfig';

import { UpsertWorkflow } from './UpsertWorkflow';

import { ChunkWorkflow } from './ChunkWorkflow';
import type { StreamChunk, PauseItem } from '../../../types/messaging/Messages';
import type { AddMessageOptions } from '../../../types/config/MessagingConfig';
import { CancellationReason } from '../../../types/config/MessagingConfig';
import type { ErrorData } from '../../../types/config/ChatSDKErrorData';
import type { FailTurnOptions } from '../../../types/config/ChatSDKInstanceMessaging';

import { HistoryWorkflow } from './HistoryWorkflow';
import type { HistoryItem } from '../../../types/messaging/History';
import type { LoadedHistory } from '../../schema/historyToMessages';
import { resetStopStreamingButton } from '../../utils/streamingUtils';

import type {
  MessageResponseHistory,
  MessageRequestHistory,
} from '../../../types/messaging/Messages';

/**
 * The message timeout a config asks for: `messaging.messageTimeoutSecs` in
 * milliseconds, `0` for none, and 150 seconds when it's left out. Boot and
 * config updates both use it.
 */
function messageTimeoutMS(publicConfig: ConversationConfig): number {
  const timeoutOverride = publicConfig.messaging?.messageTimeoutSecs;
  return timeoutOverride || timeoutOverride === 0
    ? timeoutOverride * 1000
    : 150 * 1000;
}

/** The directions the public loading counter methods accept. */
const LOADING_DIRECTIONS = new Set(['reset', 'increase', 'decrease']);

class MessageCoordinator {
  mergeMessageHistory(
    messageID: string,
    history: MessageResponseHistory | MessageRequestHistory
  ) {
    this.serviceManager.store.dispatch(
      actions.mergeMessageHistory(messageID, history)
    );
  }

  setMessageOptionSelected(messageID: string, sentMessage: MessageRequest) {
    this.serviceManager.store.dispatch(
      actions.messageSetOptionSelected(messageID, sentMessage)
    );
  }

  private historyWorkflow?: HistoryWorkflow;

  private getHistoryWorkflow() {
    return (this.historyWorkflow ??= new HistoryWorkflow(this.serviceManager));
  }

  insertHistory(messages: HistoryItem[]) {
    return this.getHistoryWorkflow().insertHistory(messages);
  }

  applyLoadedHistory(history: LoadedHistory) {
    return this.getHistoryWorkflow().applyLoadedHistory(history);
  }

  openHistoryResponsePanel(local: LocalMessageItem) {
    this.presentation?.openHistoryResponsePanel?.(local);
  }

  openHomeScreen() {
    this.presentation?.openHomeScreen?.();
  }

  changeHydrationCounter(amount: 1 | -1) {
    this.presentation?.changeChatLoadingCounter?.(amount);
  }

  changeMessageLoadingCounter(amount: 1 | -1) {
    this.presentation?.changeMessageLoadingCounter?.(amount);
  }

  markChatHydrated() {
    this.serviceManager.store.dispatch(actions.chatWasHydrated());
  }

  setRestartInProgress(value: boolean) {
    this.serviceManager.store.dispatch(actions.setIsRestarting(value));
  }

  resetMessageLoadingCounter() {
    this.presentation?.updateMessageLoadingCounter?.('reset');
  }

  resetStopButton() {
    resetStopStreamingButton(this.serviceManager.store);
  }

  resetConversationStore() {
    this.serviceManager.store.dispatch(actions.restartConversation());
  }

  private chunkWorkflow?: ChunkWorkflow;

  private getChunkWorkflow() {
    return (this.chunkWorkflow ??= new ChunkWorkflow(this.serviceManager));
  }

  receiveChunk(
    chunk: StreamChunk,
    messageID?: string,
    options?: AddMessageOptions
  ) {
    return this.getChunkWorkflow().receiveChunk(chunk, messageID, options);
  }

  waitForPause(pause: PauseItem, initialRestartCount: number) {
    return this.getChunkWorkflow().waitForPause(pause, initialRestartCount);
  }

  trackChunkRequestErrors(requestID: string, signal: AbortSignal) {
    return this.getChunkWorkflow().trackRequestErrors(requestID, signal);
  }

  bumpChunkRestartGeneration() {
    return this.getChunkWorkflow().bumpRestartGeneration();
  }

  private upsertWorkflow?: UpsertWorkflow;

  private getUpsertWorkflow() {
    return (this.upsertWorkflow ??= new UpsertWorkflow(this.serviceManager));
  }

  trackIncomingWrite(messageID: string) {
    return this.incomingWriteLifetime.trackWrite(messageID);
  }

  markIncomingComplete(messageID: string | undefined) {
    return this.getUpsertWorkflow().markComplete(messageID);
  }

  markIncomingStreaming(messageID: string | undefined) {
    return this.getUpsertWorkflow().markStreaming(messageID);
  }

  getIncomingState(messageID: string) {
    return this.getUpsertWorkflow().getState(messageID);
  }

  hasIncomingStreamingMessages() {
    return this.getUpsertWorkflow().hasStreamingMessages();
  }

  endAllIncomingStreaming(reason?: string) {
    return this.getUpsertWorkflow().endAllStreaming(reason);
  }

  endIncomingStreamingForRequest(requestID: string, generation?: number) {
    return this.getUpsertWorkflow().endStreamingForRequest(
      requestID,
      generation
    );
  }

  endIncomingStreamingMessage(messageID: string, generation?: number) {
    return this.getUpsertWorkflow().endStreamingMessage(messageID, generation);
  }

  clearIncomingMessage(messageID: string) {
    return this.getUpsertWorkflow().clear(messageID);
  }

  invalidatePendingUpserts() {
    return this.getUpsertWorkflow().invalidatePendingUpserts();
  }

  clearAllIncomingWrites(reason?: string) {
    return this.getUpsertWorkflow().clearAll(reason);
  }

  upsertMessage(
    messageID: string,
    nextState: MessageState,
    updater: UpsertMessageUpdater,
    options?: MessageWriteOptions
  ) {
    return this.getUpsertWorkflow().upsert(
      messageID,
      nextState,
      updater,
      options
    );
  }

  private fullResponseWorkflow?: FullResponseWorkflow;

  private getFullResponseWorkflow() {
    return (this.fullResponseWorkflow ??= new FullResponseWorkflow(
      this.serviceManager
    ));
  }

  isIncomingWriteStale(stamp: UpsertStamp, requestID?: string): boolean {
    return (
      !stamp.isCurrent() ||
      stamp.droppedByRestart ||
      stamp.generation !== this.incomingWriteLifetime.state.generation ||
      stamp.restartCount !== this.serviceManager.restartCount ||
      this.isRequestFromPreviousConversation(requestID)
    );
  }

  receive(
    message: MessageResponse,
    isLatestWelcomeNode = false,
    requestMessage?: MessageRequest,
    origin: 'addMessage' | 'chunk' = 'addMessage',
    isCallerCurrent: () => boolean = () => true
  ) {
    return this.getFullResponseWorkflow().receive(
      message,
      isLatestWelcomeNode,
      requestMessage,
      origin,
      isCallerCurrent
    );
  }

  runReceivedWrite(
    messageID: string,
    updater: UpsertMessageUpdater,
    options: MessageWriteOptions,
    stamp: UpsertStamp
  ) {
    return this.getFullResponseWorkflow().runReceivedWrite(
      messageID,
      updater,
      options,
      stamp
    );
  }

  handleConnectToHumanAgent(
    localMessageItem: LocalMessageItem,
    fullMessage: MessageResponse,
    isCurrent: () => boolean = () => true,
    options: { identity?: string; deduplicateByLocalID?: boolean } = {}
  ) {
    return this.getFullResponseWorkflow().handleConnectToHumanAgent(
      localMessageItem,
      fullMessage,
      isCurrent,
      options
    );
  }

  retainAgentItemPositions(messageID: string, identities: Set<string>) {
    return this.getFullResponseWorkflow().retainAgentItemPositions(
      messageID,
      identities
    );
  }

  clearProcessedAgentItems() {
    return this.getFullResponseWorkflow().clearProcessedAgentItems();
  }

  removeMessages(messageIDs: string[]) {
    return this.getFullResponseWorkflow().removeMessages(messageIDs);
  }

  dropCanceledReply(messageID: string) {
    return this.getFullResponseWorkflow().dropCanceledReply(messageID);
  }

  incomingAgentItemIdentity(message: MessageResponse, index: number) {
    return this.getFullResponseWorkflow().agentItemIdentity(message, index);
  }

  readonly incomingWriteLifetime = new IncomingWriteLifetime(
    () => this.serviceManager.restartCount
  );
  getMessagesScrollBottom() {
    return this.presentation?.getMessagesScrollBottom?.();
  }

  restoreMessagesScroll(scrollBottom: number | undefined) {
    this.presentation?.restoreMessagesScroll?.(scrollBottom);
  }

  announceSendFailure() {
    this.presentation?.announceSendFailure?.();
  }

  announceStreamStarts(messageID: string, content: StreamAnnouncementContent) {
    this.presentation?.announceStreamStarts?.(messageID, content);
  }

  private reasoningObserver?: HeadlessReasoningObserver;
  private reasoningDisposed = false;
  private stopWatchingView?: () => void;

  onInstanceReady() {
    this.reasoningObserver?.observe();
  }

  disposeReasoningObserver() {
    this.reasoningDisposed = true;
    this.stopWatchingView?.();
    this.reasoningObserver?.dispose();
  }

  /**
   * The first steps of a restart, which shutdown shares: later chunks and
   * writes from the old conversation are stale, and its loading timers end.
   * Streams it ends abort with `reason`. Returns the new generation.
   */
  beginRestart(skipHydration: boolean, reason?: string) {
    const generation = this.restart(skipHydration);

    // Increment the restart generation to filter out any chunks from the previous conversation
    this.bumpChunkRestartGeneration();

    this.clearProcessedAgentItems();

    // Mark all existing messages as belonging to the OLD generation by keeping them in the map
    // (don't clear - this way we can detect stale chunks from old messages)

    // Set isRestarting to true to signal that we're in the middle of a restart
    this.setRestartInProgress(true);

    this.serviceManager.restartCount++;
    this.clearAllIncomingWrites(reason);

    // A request that got no reply has already left the queue, so the cancel below never ends its timers.
    this.messageLoadingManager.end();
    return generation;
  }

  /**
   * Stops this chat's message work for good, through a restart's own steps:
   * {@link beginRestart}, then cancelling every queued, running, or streaming
   * request, which aborts its signal with `CancellationReason.CHAT_REMOVED`.
   * The chat's service manager calls this
   * once, after closing the store, so none of it changes state or saved
   * session data.
   */
  shutdown() {
    this.invalidatePendingUpserts();
    this.beginRestart(true, CancellationReason.CHAT_REMOVED);
    this.disposeReasoningObserver();
    return this.cancelAllMessageRequests(CancellationReason.CHAT_REMOVED);
  }

  /**
   * Starts headless reasoning delivery once no view is attached. The observer
   * then keeps the per-item sessions for both modes, and notifies only while
   * no view is attached.
   */
  private startReasoningObserver() {
    if (
      !this.reasoningObserver &&
      !this.reasoningDisposed &&
      !this.serviceManager.view?.current
    ) {
      this.reasoningObserver = new HeadlessReasoningObserver(
        this.serviceManager,
        (session, message, isCurrent) =>
          this.notifyReasoning(session, message, isCurrent)
      );
    }
  }

  /**
   * Fires reasoning user-defined responses for a mounted message. It shares the
   * headless observer's session for the item, so neither mode fires an item
   * the other already fired. `fallback` serves an item outside the visible list.
   */
  notifyMountedReasoning(
    localItemID: string,
    message: Message,
    fallback: Set<string>
  ) {
    this.notifyReasoning(
      this.reasoningObserver?.sessionFor(localItemID) ?? fallback,
      message
    );
  }

  /**
   * Forgets the reasoning items in a visible item's session that `isNamed`
   * says never got a slot, so the next mounted delivery fires them again.
   * Returns whether it forgot any. An adopting view uses it for items a
   * released chat fired with no view attached.
   */
  forgetUnnamedReasoning(
    localItemID: string,
    isNamed: (itemID: string) => boolean
  ): boolean {
    const session = this.reasoningObserver?.sessionFor(localItemID);
    let forgot = false;
    for (const itemID of [...(session ?? [])]) {
      if (!isNamed(itemID)) {
        session.delete(itemID);
        forgot = true;
      }
    }
    return forgot;
  }

  notifyReasoning(
    session: Set<string>,
    message: Message,
    isCurrent?: () => boolean
  ) {
    coordinateReasoningEvents(
      session,
      message,
      async (local, full) =>
        this.handleUserDefinedResponseItems(
          local,
          full,
          undefined,
          undefined,
          isCurrent
        ),
      isCurrent
    );
  }

  handleUserDefinedResponseItemsChunk(
    messageID: string,
    chunk: PartialOrCompleteItemChunk,
    item: DeepPartial<GenericItem>,
    isCurrent?: () => boolean
  ) {
    return messageEvents.handleUserDefinedResponseItemsChunk(
      this.serviceManager,
      this.presentation,
      messageID,
      chunk,
      item,
      isCurrent
    );
  }

  handleCustomFooterSlot(
    local: LocalMessageItem,
    message: MessageResponse,
    isCurrent?: () => boolean
  ) {
    return messageEvents.handleCustomFooterSlot(
      this.serviceManager,
      local,
      message,
      isCurrent
    );
  }

  handleCustomRequestFooterSlot(
    local: LocalMessageItem,
    message: MessageRequest
  ) {
    return messageEvents.handleCustomRequestFooterSlot(
      this.serviceManager,
      local,
      message
    );
  }

  createElementsForUserDefinedResponses(messages: AppStateMessages) {
    return messageEvents.createElementsForUserDefinedResponses(
      this.serviceManager,
      this.presentation,
      messages
    );
  }

  replayFooterSlots(messages: AppStateMessages) {
    return messageEvents.replayFooterSlots(this.serviceManager, messages);
  }

  handleUserDefinedResponseItems(
    localMessage: LocalMessageItem,
    originalMessage: Message,
    messageState?: MessageState,
    localItemsByID?: Record<string, LocalMessageItem>,
    isCurrent?: () => boolean
  ) {
    return coordinateUserDefinedResponseItems(
      this.serviceManager,
      this.presentation,
      localMessage,
      originalMessage,
      messageState,
      localItemsByID,
      isCurrent
    );
  }

  private state = new ConversationState();
  /** Each failure token's frozen error. State helpers hold no opaque data. */
  private failureErrors = new WeakMap<object, Readonly<ErrorData>>();
  private frozenErrors = new WeakSet<ErrorData>();
  private failedWhileStreaming = new Set<string>();
  private terminationWorkflow: TerminationWorkflow;
  private sendWorkflow?: SendWorkflow;
  private loadingManager?: MessageLoadingManager;
  private requestGenerations = new Map<string, number>();
  private processedMessageID: string | null = null;
  public timeoutMS: number;
  private requestQueue = new RequestQueue<PendingMessageRequest>();

  private sendOrder: SendOrder = { sendStartingHydration: null };

  /**
   * The attached view's port, looked up on each call. `view?.` here and in the
   * observer and agent service: unit tests build these on partial managers.
   */
  private get presentation(): MessagePresentationPort | undefined {
    return this.serviceManager.view?.current?.messaging;
  }

  constructor(private serviceManager: ServiceManager) {
    this.terminationWorkflow = new TerminationWorkflow(serviceManager);
    // Boot builds the coordinator before a view attaches, so the observer
    // normally starts here and lives as long as the chat.
    this.startReasoningObserver();
    this.stopWatchingView = serviceManager.view?.subscribe(() =>
      this.startReasoningObserver()
    );
  }

  /**
   * Sends the given message to the assistant. Fires `pre:send` then `send` on
   * the event bus before delegating to `customSendMessage`. Resolves when
   * `customSendMessage` completes or when the turn is stopped; rejects when
   * `customSendMessage` throws, when a `pre:send` or `send` handler throws, when
   * the send path fails terminally, or when a file upload is still in progress.
   *
   * @param message The message to send.
   * @param source The source of the message.
   * @param options Options for the sent message.
   * @param [ignoreHydration=false]
   */
  send(
    message: MessageRequest | string,
    source: MessageSendSource,
    options: SendOptions = {},
    ignoreHydration = false
  ) {
    return coordinateSend(
      this.serviceManager,
      this.presentation,
      this.sendOrder,
      message,
      source,
      options,
      ignoreHydration
    );
  }

  /** @see TerminationWorkflow.stop */
  stop(): Promise<void> {
    return this.terminationWorkflow.stop();
  }

  /** @see TerminationWorkflow.failTurn */
  failTurn(options?: FailTurnOptions): Promise<void> {
    return this.terminationWorkflow.failTurn(options);
  }

  /**
   * `messaging.clearError()`: clears the current failure, whoever set it. Message marks
   * stay. A later `clearFailure` with the cleared token does nothing.
   */
  clearError() {
    this.clearFailure(this.state.getFailure());
  }

  requestStopFromInput(markPending: () => void): Promise<void> {
    return this.terminationWorkflow.requestStopFromInput(markPending);
  }

  get inboundStreaming() {
    return this.terminationWorkflow.inboundStreaming;
  }
  get currentRequestID() {
    return this.terminationWorkflow.currentRequestID;
  }
  registerMessageController(messageID: string, controller: AbortController) {
    this.terminationWorkflow.registerMessageController(messageID, controller);
  }
  enqueueMessage(
    message: MessageRequest<any>,
    source: MessageSendSource,
    localMessageID?: string,
    options?: SendOptions
  ) {
    return this.getSendWorkflow().enqueueMessage(
      message,
      source,
      localMessageID,
      options
    );
  }
  cancelAllMessageRequests(reason?: string) {
    return this.terminationWorkflow.cancelAllMessageRequests(reason);
  }
  markCurrentMessageAsStreaming(messageID?: string, itemID?: string) {
    return this.terminationWorkflow.markCurrentMessageAsStreaming(
      messageID,
      itemID
    );
  }
  finalizeStreamingMessage(messageID: string) {
    return this.terminationWorkflow.finalizeStreamingMessage(messageID);
  }
  markStreamingResponseError(messageID: string) {
    return this.terminationWorkflow.markStreamingResponseError(messageID);
  }
  finishFailedStreamingResponse(request: PendingMessageRequest) {
    return this.terminationWorkflow.finishFailedStreamingResponse(request);
  }
  getCurrentMessageController() {
    return this.terminationWorkflow.getCurrentMessageController();
  }
  isAnyMessageStreaming() {
    return this.terminationWorkflow.isAnyMessageStreaming();
  }
  hideStopStreamingButtonIfIdle() {
    return this.terminationWorkflow.hideStopStreamingButtonIfIdle();
  }
  updateStreamingCancellation(messageID: string, cancellable?: boolean) {
    return this.terminationWorkflow.updateStreamingCancellation(
      messageID,
      cancellable
    );
  }
  clearStreamingCancellation(messageID: string) {
    return this.terminationWorkflow.clearStreamingCancellation(messageID);
  }
  clearAllStreamingCancellation() {
    return this.terminationWorkflow.clearAllStreamingCancellation();
  }
  hideStopStreamingButtonIfNoUpsertStreaming() {
    return this.terminationWorkflow.hideStopStreamingButtonIfNoUpsertStreaming();
  }
  cancelCurrentMessageRequest(reason?: string) {
    return this.terminationWorkflow.cancelCurrentMessageRequest(reason);
  }
  cancelMessageRequestByID(
    messageID: string,
    logError: boolean,
    reason?: string
  ) {
    return this.terminationWorkflow.cancelMessageRequestByID(
      messageID,
      logError,
      reason
    );
  }

  private getSendWorkflow() {
    return (this.sendWorkflow ??= new SendWorkflow(this.serviceManager));
  }

  get messageLoadingManager() {
    return (this.loadingManager ??= new MessageLoadingManager());
  }

  configureMessageTimeout(publicConfig: ConversationConfig) {
    this.timeoutMS = messageTimeoutMS(publicConfig);
  }

  get lastProcessedMessageID() {
    return this.processedMessageID;
  }

  recordProcessedMessageID(messageID: string) {
    this.processedMessageID = messageID;
  }

  runQueueIfReady() {
    return this.getSendWorkflow().runQueueIfReady();
  }

  advanceRequestQueue() {
    this.clearCurrentRequest();
    this.runQueueIfReady();
  }

  rejectFinalErrorOnMessage(
    request: PendingMessageRequest,
    text?: string,
    markFailed?: boolean
  ) {
    this.getSendWorkflow().rejectFinalErrorOnMessage(request, text, markFailed);
  }

  resolveCancelledMessage(request: PendingMessageRequest) {
    this.getSendWorkflow().resolveCancelledMessage(request);
  }

  /** A failed silent send has no message to mark, so it adds an inline error message, unless it's the welcome request. */
  addSilentSendError(request: PendingMessageRequest) {
    this.getSendWorkflow().addSilentSendError(request);
  }

  public registerRequestGeneration(
    requestID: string,
    restartGeneration: number
  ) {
    this.requestGenerations.set(requestID, restartGeneration);
  }

  public isRequestFromPreviousConversation(
    requestID: string | undefined
  ): boolean {
    const restartGeneration = this.requestGenerations.get(requestID);
    return (
      restartGeneration !== undefined &&
      restartGeneration !== this.serviceManager.restartCount
    );
  }

  /**
   * Checks the direction, and the attached view applies it. With no view, a
   * valid direction does nothing.
   */
  updateIsMessageLoadingCounter(
    direction: IncreaseOrDecrease,
    message?: string
  ): void {
    if (direction && !LOADING_DIRECTIONS.has(direction)) {
      consoleError(
        `[updateIsMessageLoadingCounter] Invalid direction: ${direction}. Valid values are undefined (with loading message), "reset", "increase" and "decrease".`
      );
    } else if (direction || message) {
      this.presentation?.updateMessageLoadingCounter?.(direction, message);
    }
  }

  /** Checks the direction, and the attached view applies it. */
  updateIsChatLoadingCounter(direction: string): void {
    if (LOADING_DIRECTIONS.has(direction)) {
      this.presentation?.updateChatLoadingCounter?.(
        direction as LoadingDirection
      );
    } else {
      consoleError(
        `[updateIsChatLoadingCounter] Invalid direction: ${direction}. Valid values are "reset", "increase" and "decrease".`
      );
    }
  }

  enqueueRequest(request: PendingMessageRequest) {
    this.requestQueue.enqueue(request);
  }

  getCurrentRequest() {
    return this.requestQueue.getCurrent();
  }

  getWaitingRequestCount() {
    return this.requestQueue.getWaitingCount();
  }

  /** The IDs of the requests waiting behind the current one. */
  waitingRequestIDs() {
    const ids = new Set<string>();
    for (let index = 0; index < this.requestQueue.getWaitingCount(); index++) {
      ids.add(this.requestQueue.getWaitingAt(index).message.id);
    }
    return ids;
  }

  getWaitingRequestAt(index: number) {
    return this.requestQueue.getWaitingAt(index);
  }

  /** @see SendWorkflow.updateRequest */
  updateRequest(requestID: string, edit: RequestEdit) {
    this.getSendWorkflow().updateRequest(requestID, edit);
  }

  getFirstWaitingRequest() {
    return this.requestQueue.getWaitingAt(0);
  }

  takeNextRequest() {
    return this.requestQueue.takeNext();
  }

  clearCurrentRequest() {
    this.requestQueue.clearCurrent();
  }

  removeWaitingRequest(messageID: string) {
    // Match the original findIndex scan: ID getters can reenter cancellation.
    const count = this.requestQueue.getWaitingCount();
    for (let index = 0; index < count; index++) {
      const request = this.requestQueue.getWaitingAt(index);
      if (request.message.id === messageID) {
        // Remove the entry now at this index, after the ID getter has run.
        return this.requestQueue.removeWaitingAt(index);
      }
    }
    return undefined;
  }

  get currentGeneration() {
    return this.state.currentGeneration;
  }

  isCurrent(generation: number) {
    return this.state.isCurrent(generation);
  }

  restart(skipHydration: boolean) {
    this.failedWhileStreaming.clear();
    this.state.restart(skipHydration);
    this.publish();
    return this.currentGeneration;
  }

  hydrationStarted() {
    this.state.hydrationStarted();
    this.publish();
    return this.currentGeneration;
  }

  hydrationFinished(generation: number) {
    if (this.state.hydrationFinished(generation)) {
      this.publish();
    }
  }

  requestStarted(
    messageID: string,
    generation = this.currentGeneration,
    request: { id?: string } = { id: messageID }
  ) {
    if (this.state.requestStarted(messageID, generation, request)) {
      // A new turn starts with no reply, even if the last one's reply has no owner.
      this.publish(true);
    }
  }

  requestFinished(messageID: string, generation = this.currentGeneration) {
    if (this.state.requestFinished(messageID, generation)) {
      this.publish();
    }
  }

  /**
   * `dropLatePartials` marks a stop the user asked for, or a turn the host failed, so later
   * partial chunks for it are dropped. A failed send or a restart leaves it off.
   */
  requestStopped(
    messageID: string,
    generation = this.currentGeneration,
    dropLatePartials = false
  ) {
    const responseIDs = this.state.requestStopped(
      messageID,
      generation,
      dropLatePartials
    );
    if (responseIDs === undefined) {
      return [];
    }
    this.publish();
    return responseIDs;
  }

  isRequestStopped(requestID?: string) {
    return this.state.isRequestStopped(requestID);
  }

  dropsLatePartials(requestID?: string) {
    return this.state.dropsLatePartials(requestID);
  }

  isResponseStopped(messageID: string) {
    return this.state.isResponseStopped(messageID);
  }

  responseRequestID(messageID: string) {
    return this.state.responseRequestID(messageID);
  }

  requestKey(messageID: string) {
    return this.state.requestKey(messageID);
  }

  hostRequestID(key: string) {
    return this.state.hostRequestID(key);
  }

  activeResponsesOf(key: string) {
    return this.state.activeResponsesOf(key);
  }

  activeResponseOwners() {
    return this.state.activeResponseOwners();
  }

  ownerlessActiveResponses() {
    return this.state.ownerlessActiveResponses();
  }

  isResponseOwnedByRequest(messageID: string, requestID: string) {
    return this.state.isResponseOwnedByRequest(messageID, requestID);
  }

  isResponseStreaming(messageID: string) {
    return this.state.isResponseStreaming(messageID);
  }

  responseRemoved(messageID: string) {
    this.state.responseRemoved(messageID);
    // A retry under the same ID starts without the old turn's failure mark.
    this.failedWhileStreaming.delete(messageID);
    this.publish();
  }

  responseStreaming(
    messageID: string,
    generation = this.currentGeneration,
    requestID?: string
  ) {
    const result = this.state.responseStreaming(
      messageID,
      generation,
      requestID
    );
    if (!result) {
      return;
    }
    // Receipt subscribers can change lifecycle state before streaming publishes again.
    if (result.receivedRequest) {
      this.publish();
    }
    this.publish();
  }

  responseReceived(
    messageID: string,
    generation = this.currentGeneration,
    requestID?: string
  ) {
    if (this.state.responseReceived(messageID, generation, requestID)) {
      this.publish();
    }
  }

  responseStopped(messageID: string, generation = this.currentGeneration) {
    if (this.state.responseStopped(messageID, generation)) {
      this.publish();
      return true;
    }
    return false;
  }

  /**
   * Records a response `failTurn` marked `FAILED_WHILE_STREAMING`, so a late upsert from the host
   * keeps the mark. Removing the response or a restart forgets it.
   */
  markResponseFailedWhileStreaming(messageID: string) {
    this.failedWhileStreaming.add(messageID);
  }

  isResponseFailedWhileStreaming(messageID: string) {
    return this.failedWhileStreaming.has(messageID);
  }

  responseFinished(messageID: string, generation = this.currentGeneration) {
    if (this.state.responseFinished(messageID, generation)) {
      this.publish();
    }
  }

  /**
   * Fails the conversation with `error`, whose fields `state.error` then
   * holds; it's the object a caller reports through `onError`, if it does.
   * `failedID` names what failed when that's not a request, such as a
   * response with no request.
   */
  fail(
    error: ErrorData,
    generation = this.currentGeneration,
    failedID = error.messageID
  ) {
    const failure = this.state.fail({ messageID: failedID }, generation);
    if (failure) {
      this.failureErrors.set(failure, this.frozenError(error));
      this.publish();
    }
    return failure;
  }

  /**
   * Freezes a copy of `error`'s outer object; `otherData` keeps its reference.
   * An error this coordinator already froze is reused, so failing again with
   * the same error publishes nothing new.
   */
  private frozenError(error: ErrorData) {
    if (this.frozenErrors.has(error)) {
      return error;
    }
    const frozen = Object.freeze({ ...error });
    this.frozenErrors.add(frozen);
    return frozen;
  }

  /** The error behind `status: 'error'`, or `null`. */
  private currentError() {
    const failure = this.state.getFailure();
    return (failure && this.failureErrors.get(failure)) ?? null;
  }

  hasFailureForRequest(messageID: string) {
    return this.state.hasFailureForRequest(messageID);
  }

  /** The current error, if it belongs to the request `messageID` names. */
  errorForRequest(messageID: string) {
    return this.hasFailureForRequest(messageID) ? this.currentError() : null;
  }

  clearFailure(failure: ReturnType<ConversationState['getFailure']>) {
    if (this.state.clearFailure(failure)) {
      this.publish();
    }
  }

  /**
   * Names `messageID` as the active response, if it belongs to the turn in flight. Writers call
   * it before the response's slots fire. The chunk path calls it before the chunk is stored, so
   * on a stream's first chunk the ID can name a message that `messages` doesn't hold yet.
   * `requestID` is the request the write names, if any.
   */
  nameActiveResponse(messageID: string, requestID?: string) {
    const { store } = this.serviceManager;
    if (
      this.isActiveResponse(this.state.getStatus(), messageID, requestID) &&
      selectActiveResponseID(store.getState()) !== messageID
    ) {
      store.dispatch(actions.setActiveResponseId(messageID));
    }
  }

  /** A failed turn has ended, even while one of its responses still streams. */
  private isActiveResponse(
    status: ConversationStatus,
    messageID: string,
    requestID?: string
  ) {
    return (
      status !== 'error' &&
      this.state.belongsToTurnInFlight(messageID, requestID)
    );
  }

  /**
   * Mirrors status, error, and the active response into the store, in one update. The active
   * response stays only while it belongs to the turn in flight, so it clears where `status`
   * leaves `submitted` or `streaming`.
   */
  private publish(startsTurn = false) {
    const status = this.state.getStatus();
    const error = this.currentError();
    const state = this.serviceManager.store.getState();
    const named = selectActiveResponseID(state);
    const activeResponseID =
      !startsTurn && named && this.isActiveResponse(status, named)
        ? named
        : null;
    if (
      state.conversationStatus !== status ||
      state.conversationError !== error ||
      named !== activeResponseID
    ) {
      this.serviceManager.store.dispatch(
        actions.setConversationLifecycle(status, error, activeResponseID)
      );
    }
  }
}

export { MessageCoordinator, messageTimeoutMS };
