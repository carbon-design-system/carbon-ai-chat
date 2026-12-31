/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import actions from '../../store/actions';
import { BusEventType } from '../../../types/events/eventBusTypes';
import { consoleError } from '../../utils/miscUtils';
import type { PendingMessageRequest } from './pendingRequestTypes';
import {
  resetStopStreamingButton,
  syncStopStreamingButton,
} from '../../utils/streamingUtils';
import { ServiceManager } from '../ServiceManager';
import { InboundStreamingCoordinator } from './InboundStreamingCoordinator';
import type { StreamResponseMeta } from './state/StreamState';
import { OnErrorType } from '../../../types/config/ErrorConfig';
import { CancellationReason } from '../../../types/config/MessagingConfig';
import type { ErrorData } from '../../../types/config/ChatSDKErrorData';
import type { FailTurnOptions } from '../../../types/config/ChatSDKInstanceMessaging';
import { MessageErrorState } from '../../../types/messaging/LocalMessageItem';
import {
  isAgentMessage,
  lastTurnRequestID,
  turnHasResponse,
  turnRequestID,
} from './state/turnTarget';

/** What `state.error.message` says when `failTurn` gets no message. */
const DEFAULT_TURN_FAILED_MESSAGE = 'The turn was marked failed.';

/** The turn `failTurn` fails. */
interface FailTarget {
  /** The request's ID in the store and in conversation state. */
  key: string;
  /** Its send runs or a response streams, so its signal aborts. */
  isActive: boolean;
  /** The current queue request, when it's this turn's. */
  pending: PendingMessageRequest | undefined;
  /** Streams no request owns, settled with the last turn. */
  ownerless: string[];
}

/** The turn a stop was started for: the current request, if any, in its chat generation. */
interface StopTarget {
  request: PendingMessageRequest | undefined;
  generation: number;
}

class TerminationWorkflow {
  /** The stop in progress. Stops of the same turn share it, so the turn is stopped once. */
  private stopping: { target: StopTarget; done: Promise<void> } | undefined;

  /**
   * `messaging.stop()`: fires `STOP_STREAMING`, then aborts the active turn, the way the
   * chat's own Stop button does. Resolves once the abort signal is delivered, or at once
   * with no active turn. Never rejects.
   */
  stop(): Promise<void> {
    if (!this.hasActiveTurn()) {
      return Promise.resolve();
    }
    return this.stopTurn(this.chatShowsStopButton(), false);
  }

  /**
   * `messaging.failTurn()`: fails the active turn, else the last one, with the display and
   * announcement of a failure the chat finds, but without `onError`. A running turn ends the way a
   * timed-out one does, not the way Stop ends it: no `STOP_STREAMING`, no "Request canceled" note.
   */
  async failTurn(options: FailTurnOptions = {}): Promise<void> {
    const { messageCoordinator } = this.serviceManager;
    // A removed chat's leftover instance does nothing.
    if (this.serviceManager.isShutdown) {
      return;
    }
    const target = this.failTurnTarget(options.messageID);
    const error: ErrorData = {
      errorType: OnErrorType.MESSAGE_COMMUNICATION,
      message: options.error?.message ?? DEFAULT_TURN_FAILED_MESSAGE,
      otherData: options.error?.otherData,
      // The ID the host's customSendMessage got, which onError reports for a failed send.
      messageID: messageCoordinator.hostRequestID(target.key),
    };
    const generation = messageCoordinator.currentGeneration;
    // A failed turn takes the new error. It already shows and announced its failure, but a send
    // the chat failed can still be waiting on the host.
    if (messageCoordinator.hasFailureForRequest(target.key)) {
      messageCoordinator.fail(error, generation, target.key);
      if (target.pending && !target.pending.isProcessed) {
        this.abortTurn(target);
        this.settleFailedRequest(target.pending, error.message);
      }
      return;
    }
    if (target.isActive) {
      this.abortTurn(target);
      // An abort listener can restart the chat, which settles the turn itself.
      if (!messageCoordinator.isCurrent(generation)) {
        return;
      }
    }
    // Only the current request's loading indicator is this turn's to end.
    const current = messageCoordinator.getCurrentRequest();
    const ownsLoading = !current || current === target.pending;
    messageCoordinator.fail(error, generation, target.key);
    // Stopping the request also drops chunks that arrive for it later, its own partials included.
    const streamingIDs = [
      ...messageCoordinator.requestStopped(target.key, generation, true),
      ...target.ownerless.filter((responseID) =>
        messageCoordinator.responseStopped(responseID, generation)
      ),
    ];
    this.showTurnFailure(target, streamingIDs, generation);
    if (ownsLoading) {
      messageCoordinator.messageLoadingManager.end();
    }
    this.settleFailedRequest(target.pending, error.message);
    this.hideStopStreamingButtonIfIdle();
    messageCoordinator.announceSendFailure();
  }

  /**
   * The turn `failTurn` targets. Its `key` is the request's ID in the store and in conversation
   * state; a `pre:send` handler may have given the host a different one. Throws for an unknown ID,
   * an agent turn, a turn that's neither active nor last, or a conversation with no turn.
   */
  private failTurnTarget(messageID: string | undefined): FailTarget {
    const { messageCoordinator } = this.serviceManager;
    const { currentKey, activeKeys, lastKey } = this.turnKeys();
    const key =
      messageID === undefined
        ? (currentKey ?? [...activeKeys][0] ?? lastKey)
        : this.turnKeyOf(messageID, activeKeys, lastKey);
    this.assertCanFail(key, messageID, activeKeys, lastKey);
    // A stream with no owner belongs to the last turn; stop() settles it the same way.
    const ownerless =
      key === lastKey ? messageCoordinator.ownerlessActiveResponses() : [];
    const current = messageCoordinator.getCurrentRequest();
    return {
      key,
      isActive: activeKeys.has(key) || ownerless.length > 0,
      pending:
        current && messageCoordinator.requestKey(current.message.id) === key
          ? current
          : undefined,
      ownerless,
    };
  }

  /**
   * The current request's key while it sends or streams; every turn with a response still
   * streaming; and the last turn, by its request's key.
   */
  private turnKeys() {
    const { messageCoordinator } = this.serviceManager;
    const current = messageCoordinator.getCurrentRequest();
    const currentKey =
      current && (!current.isProcessed || current.isStreaming)
        ? messageCoordinator.requestKey(current.message.id)
        : undefined;
    const activeKeys = messageCoordinator.activeResponseOwners();
    if (currentKey) {
      activeKeys.add(currentKey);
    }
    const lastID = lastTurnRequestID(
      this.turnMessages(),
      messageCoordinator.waitingRequestIDs()
    );
    const lastKey = lastID && messageCoordinator.requestKey(lastID);
    return { currentKey, activeKeys, lastKey };
  }

  private assertCanFail(
    key: string | undefined,
    messageID: string | undefined,
    activeKeys: ReadonlySet<string>,
    lastKey: string | undefined
  ) {
    if (!key) {
      throw new Error(
        'The conversation has no turn to fail. Call failTurn after a message is sent.'
      );
    }
    if (isAgentMessage(key, this.turnMessages())) {
      throw new Error(
        'The turn is with a human agent, so failTurn failed nothing. It fails assistant turns only.'
      );
    }
    if (!activeKeys.has(key) && key !== lastKey) {
      throw new Error(
        `The message "${messageID}" isn't in the active or last turn, so failTurn failed nothing. Pass an ID from that turn, or leave messageID out.`
      );
    }
  }

  /** The key of the request whose turn `messageID` names, by any of its IDs. */
  private turnKeyOf(
    messageID: string,
    activeKeys: ReadonlySet<string>,
    lastKey: string | undefined
  ) {
    const { messageCoordinator } = this.serviceManager;
    const turnMessages = this.turnMessages();
    if (isAgentMessage(messageID, turnMessages)) {
      throw new Error(
        `The message "${messageID}" is from a human agent chat, so failTurn failed nothing. It fails assistant turns only.`
      );
    }
    const key = messageCoordinator.requestKey(messageID);
    if (activeKeys.has(key) || key === lastKey) {
      return key;
    }
    const owner =
      turnRequestID(
        messageID,
        turnMessages,
        messageCoordinator.responseRequestID(messageID)
      ) ?? messageCoordinator.responseRequestID(messageID);
    if (!owner) {
      throw new Error(
        `No message has the ID "${messageID}", so failTurn failed nothing.`
      );
    }
    return messageCoordinator.requestKey(owner);
  }

  private turnMessages() {
    const state = this.serviceManager.store.getState();
    return {
      messageIDs: state.assistantMessageState.messageIDs,
      messagesByID: state.allMessagesByID,
    };
  }

  /** Aborts every controller the turn's send and streams listen to. They're usually one. */
  private abortTurn({ key, pending, ownerless }: FailTarget) {
    const { messageCoordinator } = this.serviceManager;
    // A chunk maps its response to whichever request is current when it lands, so an older
    // turn's late chunk can point at a newer turn's controller. That one isn't this turn's.
    const otherTurnController = pending
      ? undefined
      : messageCoordinator.getCurrentRequest()?.sendMessageController;
    const controllers = new Set<AbortController>();
    const add = (controller: AbortController | undefined) => {
      if (
        controller &&
        !controller.signal.aborted &&
        controller !== otherTurnController
      ) {
        controllers.add(controller);
      }
    };
    add(pending?.sendMessageController);
    add(this.messageAbortControllers.get(key));
    for (const responseID of [
      ...messageCoordinator.activeResponsesOf(key),
      ...ownerless,
    ]) {
      add(this.messageAbortControllers.get(responseID));
      add(
        this.inboundStreaming.getController(
          this.inboundStreaming.getStreamingMeta(responseID)?.controllerToken
        )
      );
    }
    for (const controller of controllers) {
      controller.abort(CancellationReason.TURN_FAILED);
    }
  }

  /**
   * Ends the turn's streams and marks what failed: each response still streaming shows the inline
   * error; a turn with no response marks its request failed, as a failed send does. A silent
   * request has no message to mark, so it gets an inline error message instead, as a failed silent
   * send does.
   */
  private showTurnFailure(
    { key, pending }: FailTarget,
    streamingIDs: string[],
    generation: number
  ) {
    const { messageCoordinator, store } = this.serviceManager;
    for (const responseID of streamingIDs) {
      this.inboundStreaming.clearStreamingResponse(responseID);
      this.clearStreamingCancellation(responseID);
      messageCoordinator.endIncomingStreamingMessage(responseID, generation);
      messageCoordinator.markResponseFailedWhileStreaming(responseID);
      store.dispatch(
        actions.setMessageErrorState(
          responseID,
          MessageErrorState.FAILED_WHILE_STREAMING
        )
      );
    }
    const request = store.getState().allMessagesByID[key];
    if (
      !turnHasResponse(key, this.turnMessages()) &&
      request?.history?.error_state !== MessageErrorState.FAILED
    ) {
      store.dispatch(
        actions.setMessageErrorState(key, MessageErrorState.FAILED)
      );
      if (pending) {
        messageCoordinator.addSilentSendError(pending);
      }
    }
  }

  /**
   * Settles the turn's request if it's still in the queue: a send not yet settled rejects with
   * `message`, and the queue moves on. A late resolve from the host is ignored.
   */
  private settleFailedRequest(
    pending: PendingMessageRequest | undefined,
    message: string
  ) {
    if (!pending) {
      return;
    }
    if (!pending.isProcessed) {
      // showTurnFailure marked the request, if the turn marks it.
      this.serviceManager.messageCoordinator.rejectFinalErrorOnMessage(
        pending,
        message,
        false
      );
    } else if (pending.isStreaming) {
      // The send resolved, but its chunk stream kept the queue waiting for a final response.
      pending.isStreaming = false;
      this.moveToNextQueueItem();
    }
  }

  async requestStopFromInput(markPending: () => void): Promise<void> {
    // Pending UI can flush host effects; capture visibility before calling it.
    const chatShowsButton = this.chatShowsStopButton();
    markPending();
    if (chatShowsButton) {
      return this.stopTurn(true, true);
    }
    // A button the host shows for its own work only tells the host.
    try {
      await this.serviceManager.fire({ type: BusEventType.STOP_STREAMING });
    } catch (error) {
      consoleError('Error stopping stream:', error);
      this.serviceManager.store.dispatch(
        actions.setStopStreamingButtonDisabled(false)
      );
    }
  }

  private chatShowsStopButton() {
    return this.serviceManager.store.getState().assistantInputState
      .stopStreamingButtonState.isVisible;
  }

  /** A sent message is the current request, or a response streams. Agent sends never queue. */
  private hasActiveTurn() {
    return (
      Boolean(this.serviceManager.messageCoordinator.getCurrentRequest()) ||
      this.isAnyMessageStreaming()
    );
  }

  private stopTarget(): StopTarget {
    const { messageCoordinator } = this.serviceManager;
    return {
      request: messageCoordinator.getCurrentRequest(),
      generation: messageCoordinator.currentGeneration,
    };
  }

  private isStopTarget(target: StopTarget) {
    const current = this.stopTarget();
    return (
      current.request === target.request &&
      current.generation === target.generation
    );
  }

  private stopTurn(chatShowsButton: boolean, fromButton: boolean) {
    if (this.stopping && this.isStopTarget(this.stopping.target)) {
      return this.stopping.done;
    }
    const target = this.stopTarget();
    const done = this.runStop(target, chatShowsButton, fromButton).finally(
      () => {
        if (this.stopping?.done === done) {
          this.stopping = undefined;
        }
      }
    );
    this.stopping = { target, done };
    return done;
  }

  private async runStop(
    target: StopTarget,
    chatShowsButton: boolean,
    fromButton: boolean
  ) {
    const { store } = this.serviceManager;
    const enableButton = () => {
      if (chatShowsButton) {
        store.dispatch(actions.setStopStreamingButtonDisabled(false));
      }
    };
    if (chatShowsButton) {
      store.dispatch(actions.setStopStreamingButtonDisabled(true));
    }
    try {
      await this.serviceManager.fire({ type: BusEventType.STOP_STREAMING });
    } catch (error) {
      consoleError('Error stopping stream:', error);
      // The button keeps its recovery: a failed handler leaves the turn running.
      if (fromButton) {
        enableButton();
        return;
      }
    }
    // A handler can end the turn or restart the chat; then the stop has nothing left to cancel.
    if (!this.isStopTarget(target)) {
      return;
    }
    try {
      await this.serviceManager.messageCoordinator.cancelCurrentMessageRequest();
    } catch (error) {
      consoleError('Error stopping stream:', error);
      enableButton();
    }
  }

  registerMessageController(messageID: string, controller: AbortController) {
    this.messageAbortControllers.set(messageID, controller);
  }

  private nonCancellableResponseIDs = new Set<string>();

  /**
   * The service manager to use to access services.
   */
  private serviceManager: ServiceManager;

  /**
   * Handles inbound streaming tracking and lifecycle.
   */
  public inboundStreaming: InboundStreamingCoordinator;

  /**
   * Maps message IDs to their AbortControllers. This persists even after messages are cleared from the queue,
   * allowing cancellation of streaming messages that have already "completed" from MessageCoordinator's perspective.
   */
  private messageAbortControllers = new Map<string, AbortController>();

  get currentRequestID() {
    const current = this.serviceManager.messageCoordinator.getCurrentRequest();
    return current && !current.isProcessed ? current.message.id : undefined;
  }

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
    this.inboundStreaming = new InboundStreamingCoordinator(
      this.messageAbortControllers
    );
  }

  /**
   * Performs any finishes steps necessary to complete the current queue item.
   */
  private clearCurrentQueueItem() {
    this.serviceManager.messageCoordinator.clearCurrentRequest();
  }

  /**
   * Move to next step in queue.
   */
  private moveToNextQueueItem() {
    this.serviceManager.messageCoordinator.advanceRequestQueue();
  }

  /**
   * Cancels all message requests including any that are running now and any that are waiting in the queue.
   */
  public async cancelAllMessageRequests(
    reason: string = CancellationReason.CONVERSATION_RESTARTED
  ) {
    this.clearAllStreamingCancellation();
    // Abort listeners can remove controllers from tracking before cancellation finishes.
    const messageAbortControllers = Array.from(this.messageAbortControllers);

    while (this.serviceManager.messageCoordinator.getWaitingRequestCount()) {
      await this.cancelMessageRequestByID(
        this.serviceManager.messageCoordinator.getFirstWaitingRequest().message
          .id,
        false,
        reason
      );
    }
    if (this.serviceManager.messageCoordinator.getCurrentRequest()) {
      await this.cancelMessageRequestByID(
        this.serviceManager.messageCoordinator.getCurrentRequest().message.id,
        false,
        reason
      );
      this.clearCurrentQueueItem();
    }

    // Settle every upsert-driven stream. Mirror cancelCurrentMessageRequest's
    // cleanup: if any upsert stream was running, the stop button must come down
    // now that nothing in the send-queue remains either.
    const settledUpsertStreams =
      this.serviceManager.messageCoordinator.endAllIncomingStreaming(reason);
    if (settledUpsertStreams) {
      this.hideStopStreamingButtonIfIdle();
    }

    for (const [messageID, controller] of messageAbortControllers) {
      controller.abort(reason);
      this.inboundStreaming.clearStreamingResponse(messageID);
    }
  }

  /**
   * Marks the current message as streaming so we don't clear it from the queue until FinalResponseChunk arrives.
   * Also tracks the streaming message ID in case the queue gets cleared before finalization.
   *
   * Streaming chunks can arrive with response_id/item_id values that differ from the original request message.id.
   * We record those IDs (and their AbortController) so later cancel calls can target either id.
   */
  public markCurrentMessageAsStreaming(messageID?: string, itemID?: string) {
    this.inboundStreaming.markStreaming(
      this.serviceManager.messageCoordinator.getCurrentRequest(),
      messageID,
      itemID,
      this.serviceManager.messageCoordinator.lastProcessedMessageID
    );
  }

  /**
   * Called when a FinalResponseChunk is processed to clear the streaming message from the queue.
   */
  public finalizeStreamingMessage(messageID: string) {
    const responseId = this.inboundStreaming.resolveResponseId(messageID);
    if (this.inboundStreaming.streamingMessageID === responseId) {
      this.moveToNextQueueItem();
    }
    this.inboundStreaming.clearStreamingResponse(responseId);
    this.serviceManager.messageCoordinator.responseFinished(messageID);
  }

  /** Ends response streaming without treating the associated transport as complete. */
  public markStreamingResponseError(messageID: string) {
    const responseID = this.inboundStreaming.resolveResponseId(messageID);
    const streamingMeta = this.inboundStreaming.getStreamingMeta(responseID);
    const current = this.serviceManager.messageCoordinator.getCurrentRequest();
    const isCurrentResponse = Boolean(
      current &&
      (current.message.id === responseID ||
        current.message.id === streamingMeta?.requestId ||
        (current.isStreaming &&
          this.inboundStreaming.streamingMessageID === responseID))
    );
    this.serviceManager.messageCoordinator.endIncomingStreamingMessage(
      responseID,
      isCurrentResponse ? current.generation : undefined
    );
    this.inboundStreaming.clearStreamingResponse(responseID);
    if (isCurrentResponse) {
      current.isStreaming = false;
      if (current.isProcessed) {
        this.moveToNextQueueItem();
      }
    }
    this.hideStopStreamingButtonIfIdle();
  }

  public finishFailedStreamingResponse(pendingRequest: PendingMessageRequest) {
    this.serviceManager.messageCoordinator.endIncomingStreamingForRequest(
      pendingRequest.message.id,
      pendingRequest.generation
    );
    this.serviceManager.messageCoordinator.requestStopped(
      pendingRequest.message.id,
      pendingRequest.generation
    );
    if (!pendingRequest.isStreaming) {
      return;
    }
    const responseID =
      this.inboundStreaming.streamingMessageID || pendingRequest.message.id;
    pendingRequest.isStreaming = false;
    const streamingMeta = this.inboundStreaming.getStreamingMeta(responseID);
    if (streamingMeta?.requestId !== pendingRequest.message.id) {
      return;
    }
    this.inboundStreaming.clearStreamingResponse(responseID);
    this.serviceManager.messageCoordinator.responseFinished(
      responseID,
      pendingRequest.generation
    );
  }

  getCurrentMessageController() {
    return this.serviceManager.messageCoordinator.getCurrentRequest()
      ?.sendMessageController;
  }

  /**
   * Returns true when any message is still streaming, whichever API is driving it —
   * `addMessageChunk` (tracked by {@link inboundStreaming}) or `upsertMessage` (tracked
   * by the upsert coordinator). This is the single source of truth for "is the chat still
   * producing output", so the stop streaming button does not vanish when one of several
   * concurrent streams finishes.
   */
  public isAnyMessageStreaming(): boolean {
    if (this.inboundStreaming.streamingMessageID) {
      return true;
    }
    return this.serviceManager.messageCoordinator.hasIncomingStreamingMessages();
  }

  /**
   * Hides the stop streaming button unless something is still streaming.
   */
  public hideStopStreamingButtonIfIdle() {
    if (
      !this.isAnyMessageStreaming() &&
      (!this.serviceManager.messageCoordinator.getCurrentRequest() ||
        this.serviceManager.messageCoordinator.getCurrentRequest().isProcessed)
    ) {
      resetStopStreamingButton(this.serviceManager.store);
    }
  }

  public updateStreamingCancellation(messageID: string, cancellable?: boolean) {
    if (cancellable === false) {
      this.nonCancellableResponseIDs.add(messageID);
    } else if (cancellable === true) {
      this.nonCancellableResponseIDs.delete(messageID);
    }
    syncStopStreamingButton(
      this.serviceManager.store,
      cancellable,
      this.nonCancellableResponseIDs.size > 0
    );
  }

  /**
   * Shows the stop streaming button for a new request. When another in-flight stream is in a part
   * it can't interrupt, the button's metadata latch is set before the button shows, so public
   * `canStop` never reads `true` between the writes.
   */
  public showStopStreamingButton() {
    const { store } = this.serviceManager;
    const { isVisible, isMetadataDisabled } =
      store.getState().assistantInputState.stopStreamingButtonState;
    const metadataDisabled = this.nonCancellableResponseIDs.size > 0;
    if (Boolean(isMetadataDisabled) !== metadataDisabled) {
      store.dispatch(
        actions.setStopStreamingButtonMetadataDisabled(metadataDisabled)
      );
    }
    if (!isVisible) {
      store.dispatch(actions.setStopStreamingButtonVisible(true));
    }
  }

  /**
   * Drops the message's `cancellable: false` mark, and re-enables the stop button when no other
   * message holds one. A caller that also hides the button hides it first: clearing the mark while
   * the button is up makes public `canStop` read `true` for one update.
   */
  public clearStreamingCancellation(messageID: string) {
    if (this.nonCancellableResponseIDs.delete(messageID)) {
      syncStopStreamingButton(
        this.serviceManager.store,
        undefined,
        this.nonCancellableResponseIDs.size > 0
      );
    }
  }

  public clearAllStreamingCancellation() {
    this.nonCancellableResponseIDs.clear();
    syncStopStreamingButton(this.serviceManager.store);
  }

  /**
   * Hides the stop streaming button unless an `upsertMessage` stream is still running.
   *
   * Its callers end a request or a response: a send that settles or fails, a cancel, a
   * full response, and a chunk reply's `final_response`. They hid the button
   * unconditionally before `upsertMessage` existed, so they ignore
   * {@link inboundStreaming} and ask only whether an upsert stream is live. A chunk reply
   * keeps its button until its `final_response`, not its first `complete_item`.
   */
  public hideStopStreamingButtonIfNoUpsertStreaming() {
    if (
      !this.serviceManager.messageCoordinator.hasIncomingStreamingMessages()
    ) {
      resetStopStreamingButton(this.serviceManager.store);
    }
  }

  /**
   * Cancels the current request and settles every registered chunk and upsert stream.
   */
  public async cancelCurrentMessageRequest(
    reason: string = CancellationReason.STOP_STREAMING
  ) {
    // Settle before the chunk branch, which can return early.
    this.serviceManager.messageCoordinator.endAllIncomingStreaming(reason);
    this.hideStopStreamingButtonIfIdle();

    // If there's a streaming message, cancel it even if not in queue
    if (this.inboundStreaming.streamingMessageID) {
      await this.cancelMessageRequestByID(
        this.inboundStreaming.streamingMessageID,
        false,
        reason
      );
      return;
    }

    const stoppedRequest =
      this.serviceManager.messageCoordinator.getCurrentRequest();
    if (stoppedRequest) {
      await this.cancelMessageRequestByID(
        stoppedRequest.message.id,
        false,
        reason
      );
      // Canceling usually starts the next waiting request, which then holds the slot.
      if (
        this.serviceManager.messageCoordinator.getCurrentRequest() ===
        stoppedRequest
      ) {
        this.clearCurrentQueueItem();
      }
    }
  }

  private findPendingRequestForCancellation(
    responseId: string,
    streamingEntry?: { requestId?: string }
  ) {
    if (
      this.serviceManager.messageCoordinator.getCurrentRequest()?.message.id ===
        responseId ||
      (streamingEntry &&
        this.serviceManager.messageCoordinator.getCurrentRequest()?.message
          .id === streamingEntry.requestId)
    ) {
      return this.serviceManager.messageCoordinator.getCurrentRequest();
    }

    if (
      this.serviceManager.messageCoordinator.getCurrentRequest()?.isStreaming &&
      this.inboundStreaming.streamingMessageID
    ) {
      // The streaming response_id can differ from the original message.id
      // so treat the current streaming request as a match for cancellation.
      return this.serviceManager.messageCoordinator.getCurrentRequest();
    }

    return this.serviceManager.messageCoordinator.removeWaitingRequest(
      responseId
    );
  }

  private findAbortControllerForCancellation(
    responseId: string,
    streamingEntry: StreamResponseMeta | null,
    pendingRequest?: PendingMessageRequest
  ) {
    return (
      this.messageAbortControllers.get(responseId) ||
      (streamingEntry?.requestId
        ? this.messageAbortControllers.get(streamingEntry.requestId)
        : undefined) ||
      (pendingRequest
        ? this.messageAbortControllers.get(pendingRequest.message.id)
        : undefined) ||
      this.inboundStreaming.getController(streamingEntry?.controllerToken)
    );
  }

  private async handleCancellationResolution(
    responseId: string,
    pendingRequest: PendingMessageRequest | undefined,
    controller: AbortController | undefined,
    logError: boolean,
    reason: string
  ) {
    if (!pendingRequest && !controller) {
      return;
    }

    // Abort listeners may restart the chat, so read the generation first.
    const generation = this.serviceManager.messageCoordinator.currentGeneration;
    const sendMessageController =
      controller || pendingRequest?.sendMessageController;

    // If someone is using customMessageSend, we let them know they should abort the request.
    sendMessageController?.abort(reason);

    // Clean up the controller from the map and streaming tracking
    this.inboundStreaming.clearStreamingResponse(responseId);
    if (!pendingRequest) {
      // The sender already settled, so only the response stream remains. A user stop still
      // records its request as stopped, so the request's late partial chunks are dropped.
      const coordinator = this.serviceManager.messageCoordinator;
      coordinator.responseStopped(responseId, generation);
      const requestID = coordinator.responseRequestID(responseId);
      if (requestID && reason === CancellationReason.STOP_STREAMING) {
        coordinator.requestStopped(requestID, generation, true);
      }
    }

    // Only process the pending request if it exists (it may have already been cleared from queue)
    if (pendingRequest) {
      if (reason !== CancellationReason.TIMEOUT) {
        this.serviceManager.messageCoordinator.requestStopped(
          pendingRequest.message.id,
          pendingRequest.generation,
          reason === CancellationReason.STOP_STREAMING
        );
      }
      if (reason === CancellationReason.TIMEOUT) {
        const timeoutError = {
          errorType: OnErrorType.MESSAGE_COMMUNICATION,
          message: reason,
          otherData: undefined as unknown,
          messageID: pendingRequest.message.id,
        };
        if (logError) {
          this.serviceManager.messageCoordinator.fail(
            timeoutError,
            pendingRequest.generation
          );
        }
        this.serviceManager.messageCoordinator.rejectFinalErrorOnMessage(
          pendingRequest,
          reason
        );
        if (logError) {
          // Preserve the callback's microtask boundary after rejecting the request.
          await Promise.resolve();
          this.serviceManager.actions.errorOccurred(timeoutError);
        }
      } else if (pendingRequest.isStreaming) {
        // No system message here: the host marks a stopped stream itself with
        // stream_stopped on its closing chunk, and only MessageTypeComponent reads it.
        // Mark as processed and advance the queue
        pendingRequest.sendMessagePromise.doResolve();
        pendingRequest.isProcessed = true;
        this.serviceManager.messageCoordinator.requestFinished(
          pendingRequest.message.id,
          pendingRequest.generation
        );
        this.serviceManager.messageCoordinator.responseStopped(
          responseId,
          pendingRequest.generation
        );
        // Hide and re-enable the stop streaming button now that cancellation has
        // completed; processSuccess/processError will short-circuit on isProcessed.
        // This hid unconditionally before `upsertMessage` existed, so it still ignores
        // other chunk streams; only a running upsert stream keeps the button up.
        this.hideStopStreamingButtonIfNoUpsertStreaming();
        if (
          pendingRequest ===
          this.serviceManager.messageCoordinator.getCurrentRequest()
        ) {
          this.moveToNextQueueItem();
        }
      } else {
        // Only create "Request canceled" system message if we haven't started streaming yet
        this.serviceManager.messageCoordinator.resolveCancelledMessage(
          pendingRequest
        );
      }
    }
  }

  /**
   * Cancel a message given an ID. Can be a message in process or one that is waiting to be processed.
   */
  public async cancelMessageRequestByID(
    messageID: string,
    logError: boolean,
    reason = 'Message was canceled'
  ) {
    // messageID may be an item_id or response_id; resolve to whichever streaming id we tracked.
    const responseId = this.inboundStreaming.resolveResponseId(messageID);
    this.clearStreamingCancellation(responseId);
    const streamingEntry = this.inboundStreaming.getStreamingMeta(responseId);
    const wasStreamingCurrent =
      this.inboundStreaming.streamingMessageID === responseId;

    const pendingRequest = this.findPendingRequestForCancellation(
      responseId,
      streamingEntry
    );
    const controller = this.findAbortControllerForCancellation(
      responseId,
      streamingEntry,
      pendingRequest
    );

    await this.handleCancellationResolution(
      responseId,
      pendingRequest,
      controller,
      logError,
      reason
    );

    // A canceled stream often ends without a `complete_item` or `final_response` — the
    // host simply breaks out of its loop. Nothing else would settle the items' streaming
    // flags, which left streaming-aware rendering (an in-progress markdown table, for
    // one) engaged for the rest of the session.
    if (streamingEntry) {
      this.serviceManager.store.dispatch(
        actions.endMessageStreaming(responseId)
      );
    }

    if (!pendingRequest && wasStreamingCurrent) {
      this.moveToNextQueueItem();
    }
  }
}

export { TerminationWorkflow };
