/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  CancellationReason,
  MessageState,
  UpsertMessageUpdater,
} from '../../../types/config/MessagingConfig';
import {
  GenericItem,
  Message,
  MessageRequest,
  MessageResponse,
  MessageResponseTypes,
  PauseItem,
  TextItem,
} from '../../../types/messaging/Messages';
import {
  BusEventPreReceive,
  BusEventReceive,
  BusEventType,
} from '../../../types/events/eventBusTypes';
import {
  LocalMessageItem,
  MessageErrorState,
} from '../../../types/messaging/LocalMessageItem';
import { OnErrorType } from '../../../types/config/ErrorConfig';
import isEqual from 'lodash-es/isEqual.js';
import cloneDeep from 'lodash-es/cloneDeep.js';
import type { UpsertStamp } from './incomingWriteTypes';
import { IncomingMessageService } from './inbound/IncomingMessageService';
import actions from '../../store/actions';
import {
  captureMessageEvent,
  eventLocalItems,
} from '../../utils/messageEventOwnership';
import type { MessageWriteOptions } from '../../store/messageWriteTypes';
import {
  createLocalMessageItemsForNestedMessageItems,
  findDrawIssues,
  outputItemToLocalItem,
} from '../../schema/outputItemToLocalItem';
import {
  addDefaultsToMessage,
  hasLiveHumanAgentMessage,
  isConnectToHumanAgent,
  isHiddenOutputItem,
  isPause,
  isItemStillStreaming,
  isRequest,
  streamItemID,
} from '../../utils/messageUtils';
import { consoleError } from '../../utils/miscUtils';
import {
  messageLocalItemIDs,
  topLevelLocalIDsOf,
} from '../../utils/messageScans';
import { hasDisplayableContentForItem } from '../../utils/streamingUtils';
import { ServiceManager } from '../ServiceManager';

/**
 * Whether `next` is the same version of `previous` with only its native upsert error mark
 * changed. Marking an item errored writes a new local item, but its content is unchanged.
 */
function isOnlyUpsertErrorChange(
  previous: LocalMessageItem | undefined,
  next: LocalMessageItem
): boolean {
  if (!previous || previous.item !== next.item) {
    return false;
  }
  const differs = <T extends object>(a: T, b: T, ignore: keyof T) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)] as (keyof T)[])].some(
      (key) => key !== ignore && a[key] !== b[key]
    );
  return (
    !differs(previous, next, 'ui_state') &&
    !differs(previous.ui_state, next.ui_state, 'upsertError')
  );
}

/**
 * Whether an upserted item counts as content for the stream-start announcement. A text
 * item whose `text` isn't a string doesn't, and checking it would throw trimming it.
 */
function isAnnounceableContent(item: GenericItem): boolean {
  if (
    item.response_type === MessageResponseTypes.TEXT &&
    typeof (item as TextItem).text !== 'string'
  ) {
    return false;
  }
  return hasDisplayableContentForItem(item, item.response_type);
}

const VALID_STATES = new Set<MessageState>([
  MessageState.STREAMING,
  MessageState.COMPLETE,
  MessageState.ERROR,
]);

/**
 * One item of an upserted message, paired with the local item the reducer shows for it.
 */
interface FanOutEntry {
  index: number;
  item: GenericItem;
  isHidden: boolean;
  /** Undefined for a hidden item, which has no local item of its own. */
  shownLocalItem: LocalMessageItem | undefined;
}

/**
 * What a fan-out compares against to skip items that did not change.
 */
interface SkipsUnchanged {
  refsBefore: Map<string, LocalMessageItem>;
  previousItems: GenericItem[];
}

/**
 * Private incoming write workflow owned by MessageCoordinator. It preserves the native
 * upsert flow and the shared full/chunk write dispatcher:
 *
 * - Serialize concurrent `upsertMessage` calls for the same message ID so the reducer
 *   sees them in caller order. Different IDs run in parallel by construction.
 * - Track the most recent {@link MessageState} for each message ID. `addMessage` and
 *   `addMessageChunk` call {@link markComplete} / {@link markStreaming} so that mixing
 *   those APIs with `upsertMessage` does not double-fire `pre:receive` / `receive`.
 * - Track which message IDs are currently mid-stream, so the stop streaming button
 *   survives one concurrent stream finishing while another is still running.
 */

class UpsertWorkflow {
  private readonly serviceManager: ServiceManager;
  private readonly incomingMessageService = new IncomingMessageService();

  private get lifetime() {
    return this.serviceManager.messageCoordinator.incomingWriteLifetime;
  }

  trackWrite(messageID: string) {
    return this.lifetime.trackWrite(messageID);
  }

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /**
   * Records that the message with the given ID has reached
   * {@link MessageState.COMPLETE}. Safe to call repeatedly.
   */
  markComplete(messageID: string | undefined) {
    if (messageID) {
      this.lifetime.state.stateByID.set(messageID, MessageState.COMPLETE);
      this.lifetime.streamingControllers.delete(messageID);
      // `addMessage` and history already ran, or are running, this message's pauses, so
      // a later upsert of it must not run them again. Always overwrite, even when upsert
      // has already advanced the cursor: a finite count would let a subsequent upsert
      // replay pauses from the wrong index.
      this.lifetime.state.pausesRunByID.set(messageID, Infinity);
      // If a streaming upsert was in progress for this id, `addMessage` delivering the
      // same id closes the stream. Without this, the stop button would stay up with
      // nothing left to take it down.
      if (this.lifetime.state.streamingIDs.delete(messageID)) {
        this.serviceManager.messageCoordinator.responseFinished(messageID);
        this.serviceManager.messageCoordinator.hideStopStreamingButtonIfIdle();
      }
      const { messageCoordinator } = this.serviceManager;
      if (
        messageCoordinator.inboundStreaming.streamingMessageID === messageID
      ) {
        // A chunk reply never enters `streamingIDs`, so its finished stream hides the button here.
        messageCoordinator.hideStopStreamingButtonIfNoUpsertStreaming();
      }
      // After the hide, so clearing the message's `cancellable: false` mark can't make
      // public `canStop` read `true` while the button is still up.
      this.serviceManager.messageCoordinator.clearStreamingCancellation(
        messageID
      );
    }
  }

  /**
   * Records that the message with the given ID is mid-stream
   * ({@link MessageState.STREAMING}). Safe to call repeatedly.
   */
  markStreaming(messageID: string | undefined) {
    if (messageID) {
      this.lifetime.state.stateByID.set(messageID, MessageState.STREAMING);
    }
  }

  /**
   * Returns the most recent recorded {@link MessageState} for the given ID, or
   * `undefined` when no state has been recorded.
   */
  getState(messageID: string): MessageState | undefined {
    return this.lifetime.state.stateByID.get(messageID);
  }

  /**
   * Returns true when any message is currently mid-stream via `upsertMessage`.
   */
  hasStreamingMessages(): boolean {
    return this.lifetime.state.streamingIDs.size > 0;
  }

  /**
   * Settles every message still registered as mid-stream and drops the registrations.
   *
   * A canceled `upsertMessage` stream has no terminal upsert to settle it — the host is
   * told to stop and simply stops calling. Nothing else drains `streamingIDs`, so
   * without this the stop streaming button stays visible and the items keep rendering
   * mid-stream for the rest of the session.
   *
   * Cancellation settles every registered ID. Only ownerless streams can register
   * again on a later write; a stopped request can still update its content.
   */
  endAllStreaming(reason: string = CancellationReason.STOP_STREAMING): boolean {
    const controllers = new Set(this.lifetime.streamingControllers.values());
    const settledAny = this.lifetime.state.streamingIDs.size > 0;
    const lifecycle = this.serviceManager.messageCoordinator;
    for (const messageID of this.lifetime.state.streamingIDs) {
      const requestID = lifecycle.responseRequestID(messageID);
      if (requestID) {
        lifecycle.requestStopped(
          requestID,
          undefined,
          reason === CancellationReason.STOP_STREAMING
        );
      }
      this.endStreamingMessage(messageID);
    }
    for (const controller of controllers) {
      controller.abort(reason);
    }
    return settledAny;
  }

  endStreamingForRequest(requestID: string, generation?: number) {
    const responseIDs =
      this.serviceManager.messageCoordinator.requestStopped(
        requestID,
        generation
      ) ?? [];
    let settledAny = false;
    for (const messageID of responseIDs) {
      this.endStreamingMessage(messageID);
      this.serviceManager.messageCoordinator.inboundStreaming.clearStreamingResponse(
        messageID
      );
      settledAny = true;
    }
    if (settledAny) {
      this.serviceManager.messageCoordinator.hideStopStreamingButtonIfNoUpsertStreaming();
    }
  }

  /**
   * A response marked by `failTurn` keeps its inline error when a late write sets no error state
   * of its own.
   */
  private keepTurnFailureMark(messageID: string, message: MessageResponse) {
    if (
      this.serviceManager.messageCoordinator.isResponseFailedWhileStreaming(
        messageID
      ) &&
      message.history?.error_state === undefined
    ) {
      message.history = {
        ...message.history,
        error_state: MessageErrorState.FAILED_WHILE_STREAMING,
      };
    }
  }

  endStreamingMessage(messageID: string, generation?: number) {
    this.lifetime.state.streamingIDs.delete(messageID);
    this.lifetime.streamingControllers.delete(messageID);
    this.serviceManager.messageCoordinator.responseFinished(
      messageID,
      generation
    );
    this.serviceManager.messageCoordinator.clearStreamingCancellation(
      messageID
    );
    const refsBefore = this.snapshotLocalItemRefs(messageID);
    this.serviceManager.store.dispatch(actions.endMessageStreaming(messageID));
    this.reportUndrawableItems(messageID, refsBefore, false);
  }

  /**
   * Drops the in-flight promise chain, the recorded state, any streaming registration,
   * the pause record, and any reveal under way for a single message ID. Called from
   * `removeMessages`.
   */
  clear(messageID: string) {
    const pending = this.lifetime.state.pendingWrites.get(messageID);
    if (pending) {
      pending.valid = false;
      this.lifetime.state.pendingWrites.delete(messageID);
    }
    this.serviceManager.messageCoordinator.clearStreamingCancellation(
      messageID
    );
    const wasStreaming = this.lifetime.state.streamingIDs.has(messageID);
    this.lifetime.state.stateByID.delete(messageID);
    this.lifetime.chainByID.delete(messageID);
    this.lifetime.state.streamingIDs.delete(messageID);
    this.lifetime.streamingControllers.delete(messageID);
    this.serviceManager.messageCoordinator.responseRemoved(messageID);
    this.lifetime.state.pausesRunByID.delete(messageID);
    if (wasStreaming) {
      this.serviceManager.messageCoordinator.hideStopStreamingButtonIfIdle();
    }
  }

  /**
   * Drops every upsert whose updater hasn't resolved yet, including one still queued
   * behind another write for its message. Writes past their updater go on.
   */
  invalidatePendingUpserts() {
    this.lifetime.state.updaterGeneration++;
  }

  /**
   * Drops every entry from every collection. Called from `restartConversation` and
   * from {@link ChatInstance.destroySession} so a reset chat does not carry stale state
   * into a fresh session, and from shutdown with its own abort reason.
   */
  clearAll(reason: string = CancellationReason.CONVERSATION_RESTARTED) {
    const controllers = new Set(this.lifetime.streamingControllers.values());
    for (const controller of controllers) {
      controller.abort(reason);
    }
    this.serviceManager.messageCoordinator.clearAllStreamingCancellation();
    this.lifetime.state.generation++;
    this.lifetime.chainByID.clear();
    this.lifetime.state.stateByID.clear();
    for (const messageID of this.lifetime.state.streamingIDs) {
      this.serviceManager.messageCoordinator.responseFinished(messageID);
    }
    this.lifetime.state.streamingIDs.clear();
    this.lifetime.streamingControllers.clear();
    this.lifetime.state.pausesRunByID.clear();
    this.lifetime.state.pendingWrites.clear();
  }

  /**
   * Entry point for `instance.messaging.upsertMessage`. See {@link UpsertMessageUpdater}
   * for the updater contract. The chat's own callers pass `options` to say which
   * public method the write comes from; the public `upsertMessage` never does.
   */
  async upsert(
    messageID: string,
    nextState: MessageState,
    updater: UpsertMessageUpdater,
    options: MessageWriteOptions = {}
  ): Promise<void> {
    if (typeof messageID !== 'string' || messageID.length === 0) {
      throw new TypeError(
        'upsertMessage: messageID must be a non-empty string.'
      );
    }
    if (!VALID_STATES.has(nextState)) {
      throw new TypeError(
        `upsertMessage: state must be a MessageState value, received ${String(
          nextState
        )}.`
      );
    }
    if (typeof updater !== 'function') {
      throw new TypeError('upsertMessage: updater must be a function.');
    }

    const write = this.trackWrite(messageID);
    const stamp = this.takeStamp(
      () => write.isCurrent() && (options.isCurrent?.() ?? true)
    );
    try {
      if (this.isStale(stamp)) {
        return;
      }
      // Received writes retain their independent reveal and event timing.
      if (
        options.origin === 'addMessage' ||
        (options.origin === 'chunk' && nextState !== MessageState.STREAMING)
      ) {
        return await this.runReceivedWrite(messageID, updater, options, stamp);
      }
      if (options.origin === 'chunk') {
        return await this.enqueue(messageID, () =>
          this.runChunkWrite(messageID, updater, options, stamp)
        );
      }
      const requestID = this.serviceManager.messageCoordinator.currentRequestID;
      return await this.enqueue(messageID, () =>
        this.runOne(messageID, nextState, updater, options, stamp, requestID)
      );
    } finally {
      write.release();
    }
  }

  /**
   * Appends `worker` to the per-id promise chain for `messageID` and returns the
   * resulting promise. A predecessor failure for this id does not poison the new entry.
   * The chain entry is cleaned up once `worker` settles.
   */
  private enqueue(
    messageID: string,
    worker: () => Promise<void>
  ): Promise<void> {
    return this.lifetime.enqueue(messageID, worker);
  }

  private async runOne(
    messageID: string,
    nextState: MessageState,
    updater: UpsertMessageUpdater,
    options: MessageWriteOptions,
    stamp: UpsertStamp,
    requestID?: string
  ): Promise<void> {
    // A restart while the updater or `pre:receive` is pending must not write into the
    // new conversation, the same check `addMessage` makes. One that began while this
    // upsert waited behind another write drops it before its updater runs.
    this.markDroppedByRestart(stamp);
    if (this.isStale(stamp)) {
      return;
    }
    const { restartCount: initialRestartCount } = stamp;

    // Fill in `history.timestamp`, `thread_id`, and `ui_state_internal` defaults the
    // way `addMessage` does. Without these, message components render-crash because
    // they read `message.history.timestamp` directly.
    const result = addDefaultsToMessage(
      await this.runUpdater(messageID, updater, stamp)
    );
    const isStale = () => this.isStale(stamp, result.request_id);
    if (isStale()) {
      return;
    }
    this.serviceManager.messageCoordinator.messageLoadingManager.end();
    if (isStale()) {
      return;
    }

    const { willFireReceive, settlesMessage } =
      this.incomingMessageService.transitionOf(
        this.lifetime.state.stateByID.get(messageID),
        nextState
      );

    if (willFireReceive) {
      const canceled = await this.firePreReceive(messageID, result, isStale);
      if (isStale()) {
        return;
      }
      if (canceled) {
        await this.serviceManager.messageCoordinator.dropCanceledReply(
          messageID
        );
        return;
      }
    }

    this.markNonWelcomeReply(nextState, options);

    if (isStale()) {
      return;
    }
    const ownerRequestID =
      result.request_id ??
      this.serviceManager.messageCoordinator.responseRequestID(messageID) ??
      requestID;
    const isStopped =
      this.serviceManager.messageCoordinator.isRequestStopped(ownerRequestID);
    const refsBefore = this.snapshotLocalItemRefs(messageID);
    const previousMessage = this.serviceManager.store.getState()
      .allMessagesByID[messageID] as MessageResponse | undefined;
    const holdFromIndex = this.findPauseToRun(messageID, result);
    const previousState = this.serviceManager.store.getState();
    const originalLocalIDs =
      holdFromIndex === Infinity
        ? []
        : [...topLevelLocalIDsOf(previousState, messageID, 'pause filter')];
    // Marked before the copy, so the slot events' message keeps the mark too.
    this.keepTurnFailureMark(messageID, result);
    const ownedResult = this.incomingMessageService.copyNativeMessage(result);
    this.serviceManager.store.dispatch(
      actions.upsertMessage(
        ownedResult,
        nextState === MessageState.STREAMING && !isStopped,
        holdFromIndex,
        { ...options, nativeMessageState: nextState }
      )
    );
    if (isStale()) {
      return;
    }
    const committedResult = this.serviceManager.store.getState()
      .allMessagesByID[messageID] as MessageResponse;
    stamp.eventMessage = committedResult;
    stamp.eventHoldFromIndex = holdFromIndex;
    stamp.originalLocalIDs = originalLocalIDs;
    this.reportUndrawableItems(
      messageID,
      refsBefore,
      !(isStopped && nextState === MessageState.STREAMING)
    );

    if (isStale()) {
      return;
    }
    this.serviceManager.messageCoordinator.retainAgentItemPositions(
      messageID,
      new Set(
        (committedResult.output?.generic ?? []).flatMap((item, index) =>
          isConnectToHumanAgent(item)
            ? [
                this.serviceManager.messageCoordinator.incomingAgentItemIdentity(
                  committedResult,
                  index
                ),
              ]
            : []
        )
      )
    );

    // Before the slot fan-out below: `serviceManager.fire` does not swallow listener
    // exceptions, so a throwing user-defined-response handler would skip everything
    // after `fanOutChangedSlots` — leaving the button up with nothing registered to
    // take it down.
    this.settleStreamingLiveness(
      messageID,
      nextState,
      committedResult,
      holdFromIndex,
      ownerRequestID
    );

    await this.fanOutChangedSlots(
      messageID,
      result,
      isStopped && nextState === MessageState.STREAMING
        ? MessageState.COMPLETE
        : nextState,
      refsBefore,
      previousMessage,
      settlesMessage,
      0,
      holdFromIndex,
      stamp
    );
    if (isStale()) {
      return;
    }

    const revealed = await this.revealAfterPauses(
      messageID,
      result,
      nextState,
      holdFromIndex,
      originalLocalIDs,
      initialRestartCount,
      stamp
    );
    if (!revealed || isStale()) {
      return;
    }

    if (nextState === MessageState.COMPLETE) {
      await this.handleNewConnectToAgentItems(messageID, result, stamp);
      if (isStale()) {
        return;
      }
    }

    this.lifetime.state.stateByID.set(messageID, nextState);

    if (willFireReceive) {
      await this.firePostReceiveAndFinalize(messageID, result, stamp);
    } else if (nextState !== MessageState.STREAMING) {
      this.serviceManager.messageCoordinator.finalizeStreamingMessage(
        messageID
      );
    }
  }

  private takeStamp(isCurrent: () => boolean): UpsertStamp {
    return {
      generation: this.lifetime.state.generation,
      updaterGeneration: this.lifetime.state.updaterGeneration,
      restartCount: this.serviceManager.restartCount,
      isCurrent,
    };
  }

  /**
   * Picks the returning-user home screen, as `addMessage` does — but not for a welcome
   * message, which should leave the home screen selector alone.
   */
  private markNonWelcomeReply(
    nextState: MessageState,
    options: MessageWriteOptions
  ) {
    if (nextState === MessageState.COMPLETE && !options.isLatestWelcomeNode) {
      this.serviceManager.store.dispatch(
        actions.updateHasSentNonWelcomeMessage(true)
      );
    }
  }

  /** A restart that began before this upsert's updater resolved drops it, even if canceled. */
  private markDroppedByRestart(stamp: UpsertStamp) {
    stamp.droppedByRestart =
      stamp.updaterGeneration !== this.lifetime.state.updaterGeneration;
  }

  private isStale(stamp: UpsertStamp, requestID?: string): boolean {
    return this.serviceManager.messageCoordinator.isIncomingWriteStale(
      stamp,
      requestID
    );
  }
  /**
   * Stores a streaming write from `addMessageChunk`. Until `final_response` the chunk path
   * keeps its own events, announcements, stop button, and send-queue hold, and records
   * its own receive state, so none of the upsert lifecycle runs here. The message is
   * stored as the updater returns it, without defaults, as the chunk path always has.
   */
  private async runChunkWrite(
    messageID: string,
    updater: UpsertMessageUpdater,
    options: MessageWriteOptions,
    stamp: UpsertStamp
  ): Promise<void> {
    if (this.isStale(stamp)) {
      return;
    }
    // This updater is the chat's immutable chunk merge, not a host callback.
    const result = await updater(this.getStoredResponse(messageID));
    if (!this.isStale(stamp, result.request_id)) {
      const isStopped = this.serviceManager.messageCoordinator.isRequestStopped(
        options.chunk?.requestID
      );
      this.serviceManager.store.dispatch(
        actions.upsertMessage(result, true, undefined, {
          ...options,
          chunk: { ...options.chunk, isStopped },
        })
      );
    }
  }

  /**
   * Stores a message from `addMessage`, or a chunk stream's `final_response`, the way
   * `addMessage` always has. `receive()` has already fired `pre:receive` and checked for a
   * restart.
   *
   * The message is stored first, with none of its items showing beyond the ones a stream
   * already shows. `receive` fires next, without waiting for the items, which then show
   * one at a time. A failure while storing the message is logged, and `receive` still
   * fires. The write never joins the per-id chain, so it runs beside any other write for
   * this id, and the write ends once `receive` has fired. A `receive` handler's error
   * rejects the write.
   */
  private runReceivedWrite(
    messageID: string,
    updater: UpsertMessageUpdater,
    options: MessageWriteOptions,
    stamp: UpsertStamp
  ): Promise<void> {
    return this.serviceManager.messageCoordinator.runReceivedWrite(
      messageID,
      updater,
      options,
      stamp
    );
  }

  /**
   * Returns the index in `output.generic` of the first `pause` item of the message that
   * has not run yet, or `Infinity` when there is none. Items from there on are held back.
   */
  private findPauseToRun(messageID: string, result: MessageResponse): number {
    const pausesRun = this.lifetime.state.pausesRunByID.get(messageID) ?? 0;
    let pausesSeen = 0;
    for (const [index, item] of (result.output?.generic ?? []).entries()) {
      if (item && isPause(item)) {
        if (pausesSeen === pausesRun) {
          return index;
        }
        pausesSeen++;
      }
    }
    return Infinity;
  }

  /**
   * Reveals the items held back behind `pause` items, the way `addMessage` does: waits
   * out each pause, with the typing indicator up when it asks for one, then shows and
   * fans out the items up to the next pause. Returns false when a restart or removal
   * during a pause, or a restart during a fan-out, means the write should go no further.
   */
  private async revealAfterPauses(
    messageID: string,
    result: MessageResponse,
    nextState: MessageState,
    holdFromIndex: number,
    originalLocalIDs: string[],
    initialRestartCount: number,
    stamp: UpsertStamp
  ): Promise<boolean> {
    const { store } = this.serviceManager;
    const generic = result.output?.generic ?? [];
    let pauseIndex = holdFromIndex;

    while (pauseIndex < generic.length) {
      await this.serviceManager.messageCoordinator.waitForPause(
        generic[pauseIndex] as PauseItem,
        initialRestartCount
      );
      if (
        this.isStale(stamp, result.request_id) ||
        !store.getState().allMessagesByID[messageID]
      ) {
        return false;
      }
      this.lifetime.state.pausesRunByID.set(
        messageID,
        (this.lifetime.state.pausesRunByID.get(messageID) ?? 0) + 1
      );

      // A stop pressed during the pause settled the stream, so the reveal must not put
      // the items back mid-stream.
      const isStreaming =
        nextState === MessageState.STREAMING &&
        this.lifetime.state.streamingIDs.has(messageID);
      const revealState =
        nextState === MessageState.STREAMING && !isStreaming
          ? MessageState.COMPLETE
          : nextState;
      const revealFromIndex = pauseIndex + 1;
      const previousHoldFromIndex = pauseIndex;
      pauseIndex = this.findPauseToRun(messageID, result);
      const refsBefore = this.snapshotLocalItemRefs(messageID);
      this.keepTurnFailureMark(messageID, result);
      const ownedResult = this.incomingMessageService.copyNativeMessage(result);
      store.dispatch(
        actions.upsertMessage(ownedResult, isStreaming, pauseIndex, {
          nativeMessageState: revealState,
          pauseReveal: { originalLocalIDs, previousHoldFromIndex },
        })
      );
      if (this.isStale(stamp, result.request_id)) {
        return false;
      }
      stamp.eventMessage = store.getState().allMessagesByID[
        messageID
      ] as MessageResponse;
      stamp.eventHoldFromIndex = pauseIndex;
      this.reportUndrawableItems(messageID, refsBefore);
      if (this.isStale(stamp, result.request_id)) {
        return false;
      }
      if (isStreaming) {
        this.announceStreamStarts(result, pauseIndex);
      }
      await this.fanOutChangedSlots(
        messageID,
        result,
        revealState,
        refsBefore,
        // firesEveryItem=true means previousMessage is unused; pass undefined
        // so a future caller can't accidentally copy this self-reference and
        // get silent event suppression.
        undefined,
        true,
        revealFromIndex,
        pauseIndex,
        stamp
      );
      if (this.isStale(stamp, result.request_id)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Runs the `connect_to_agent` handling `addMessage` gives, once per item: the first
   * time the item completes, including hidden items. The item is marked
   * before the availability check starts, so a later upsert never repeats it. The check
   * uses the write's lifetime guard so removal or restart drops its result.
   */
  private async handleNewConnectToAgentItems(
    messageID: string,
    result: MessageResponse,
    stamp: UpsertStamp
  ): Promise<void> {
    const { store } = this.serviceManager;
    for (const entry of this.fanOutEntries(messageID, result, Infinity)) {
      if (this.isStale(stamp, result.request_id)) {
        return;
      }
      if (!isConnectToHumanAgent(entry.item)) {
        continue;
      }
      if (entry.shownLocalItem?.ui_state.connectToAgentHandled) {
        continue;
      }
      const item = this.localItemToFanOut(messageID, result, entry, undefined);
      if (!item) {
        continue;
      }
      store.dispatch(
        actions.setMessageUIProperty(
          item.ui_state.id,
          'connectToAgentHandled',
          true
        )
      );
      if (this.isStale(stamp, result.request_id)) {
        return;
      }
      const eventValues = this.captureUpsertEvent(messageID, result, stamp);
      if (!eventValues) {
        return;
      }
      const eventItem = entry.isHidden
        ? item
        : eventValues.localItems[item.ui_state.id];
      if (!eventItem) {
        continue;
      }
      try {
        await this.serviceManager.messageCoordinator.handleConnectToHumanAgent(
          eventItem,
          result,
          () => !this.isStale(stamp, result.request_id),
          {
            identity:
              this.serviceManager.messageCoordinator.incomingAgentItemIdentity(
                result,
                entry.index
              ),
          }
        );
      } finally {
        eventValues.commit();
      }
    }
  }

  /**
   * Records whether `messageID` is still streaming, then brings the stop button and the
   * stream-start announcements in line with that.
   */
  private settleStreamingLiveness(
    messageID: string,
    nextState: MessageState,
    result: MessageResponse,
    holdFromIndex: number,
    requestID?: string
  ) {
    const lifecycle = this.serviceManager.messageCoordinator;
    if (
      nextState === MessageState.STREAMING &&
      lifecycle.isRequestStopped(requestID)
    ) {
      this.endStreamingMessage(messageID);
      this.serviceManager.messageCoordinator.hideStopStreamingButtonIfIdle();
      return;
    }
    if (nextState === MessageState.STREAMING) {
      this.lifetime.state.stateByID.set(messageID, nextState);
      if (!this.lifetime.state.streamingIDs.has(messageID)) {
        const controller =
          this.serviceManager.messageCoordinator.getCurrentMessageController();
        if (controller) {
          this.lifetime.streamingControllers.set(messageID, controller);
        }
      }
      this.lifetime.state.streamingIDs.add(messageID);
      lifecycle.responseStreaming(messageID, undefined, requestID);
      this.syncStopStreamingButton(nextState, result, false);
      this.announceStreamStarts(result, holdFromIndex);
      return;
    }
    const wasStreaming = this.lifetime.state.streamingIDs.delete(messageID);
    this.lifetime.streamingControllers.delete(messageID);
    if (nextState === MessageState.COMPLETE) {
      lifecycle.responseReceived(messageID, undefined, requestID);
    }
    lifecycle.responseFinished(messageID);
    this.syncStopStreamingButton(nextState, result, wasStreaming);
  }

  private syncStopStreamingButton(
    nextState: MessageState,
    result: MessageResponse,
    wasStreaming: boolean
  ) {
    const { messageCoordinator } = this.serviceManager;

    if (nextState === MessageState.STREAMING) {
      const flags = (result.output?.generic ?? []).map(
        (item) => item?.streaming_metadata?.cancellable
      );
      if (flags.includes(false)) {
        messageCoordinator.updateStreamingCancellation(result.id, false);
      } else if (flags.includes(true)) {
        messageCoordinator.updateStreamingCancellation(result.id, true);
      }
      return;
    }

    // COMPLETE and ERROR are both terminal for this message — but the affordance only
    // goes away once nothing else is streaming. `runOne` already dropped this message
    // from `streamingIDs` above, so the check below reads "is anything *else* live".
    // A message that never streamed leaves the button alone: it may be up for another
    // request (`showStopButtonImmediately`), and upserts never touched it before.
    if (wasStreaming) {
      messageCoordinator.hideStopStreamingButtonIfIdle();
    }
    // After the hide, so clearing this message's `cancellable: false` mark can't make
    // public `canStop` read `true` while the button is still up.
    messageCoordinator.clearStreamingCancellation(result.id);
  }

  /**
   * Announces reasoning start and streaming start for a streaming message, once each,
   * the way `addMessageChunk` does. Only items that show count as content: not the ones
   * the reducer hides, not a pause, and not the ones held back from `holdFromIndex` on.
   */
  private announceStreamStarts(result: MessageResponse, holdFromIndex: number) {
    const { message_options: messageOptions } = result;
    this.serviceManager.messageCoordinator.announceStreamStarts(result.id, {
      hasReasoning: Boolean(messageOptions?.reasoning),
      hasDisplayableContent: (result.output?.generic ?? []).some(
        (item, index) =>
          item &&
          index < holdFromIndex &&
          !isPause(item) &&
          !isHiddenOutputItem(result, item) &&
          isAnnounceableContent(item)
      ),
      responseUserProfile: messageOptions?.response_user_profile,
    });
  }

  /**
   * Reads the stored response for `messageID`, throwing `ErrorType` when the ID names a request.
   */
  private getStoredResponse(
    messageID: string,
    ErrorType: new (message: string) => Error = Error
  ): MessageResponse | undefined {
    const existing = this.serviceManager.store.getState().allMessagesByID[
      messageID
    ] as Message | undefined;

    if (existing && isRequest(existing as MessageRequest)) {
      throw new ErrorType(
        `upsertMessage: messageID "${messageID}" refers to a non-assistant message and cannot be upserted.`
      );
    }

    return existing as MessageResponse | undefined;
  }

  /**
   * Gives the host a private copy and validates the returned response and ID.
   */
  private async runUpdater(
    messageID: string,
    updater: UpsertMessageUpdater,
    stamp: UpsertStamp
  ): Promise<MessageResponse> {
    const existing = this.getStoredResponse(messageID, TypeError);
    const previousMessage = existing ? cloneDeep(existing) : undefined;
    let result = await updater(previousMessage);
    this.markDroppedByRestart(stamp);

    result = this.incomingMessageService.prepareUpsertMessage(result);
    if (isRequest(result) || hasLiveHumanAgentMessage(result)) {
      throw new TypeError(
        'upsertMessage: updater must return an assistant message, not a request or a human-agent message.'
      );
    }
    if (Object.isFrozen(result.history)) {
      result.history = { ...result.history };
    }
    result.ui_state_internal = {
      ...previousMessage?.ui_state_internal,
      ...result.ui_state_internal,
    };

    if (result.id === undefined || result.id === null) {
      result.id = messageID;
    } else if (result.id !== messageID) {
      throw new TypeError(
        `upsertMessage: updater returned message id "${result.id}" but call was for "${messageID}".`
      );
    }

    return result;
  }

  /**
   * Phase 2: fire `pre:receive` and re-validate the id in case a listener mutated it.
   * Returns true when a handler canceled the write.
   */
  private async firePreReceive(
    messageID: string,
    result: MessageResponse,
    isStale: () => boolean
  ): Promise<boolean> {
    const preReceiveEvent: BusEventPreReceive = {
      type: BusEventType.PRE_RECEIVE,
      data: result,
    };
    await this.serviceManager.fire(preReceiveEvent, () => !isStale());
    if (result.id !== messageID) {
      if (!result.id) {
        result.id = messageID;
      } else {
        throw new TypeError(
          `upsertMessage: pre:receive handler changed message id from "${messageID}" to "${result.id}".`
        );
      }
    }
    return Boolean(preReceiveEvent.cancel);
  }

  /**
   * Phase 3: snapshot `LocalMessageItem` references for `messageID` so phase 4 can
   * detect which items the reducer reused verbatim. The reducer preserves the
   * reference-equality of unchanged items (see `reducerUtils.applyAssistantMessageState`),
   * which is what makes this diff cheap and correct.
   */
  private snapshotLocalItemRefs(
    messageID: string
  ): Map<string, LocalMessageItem> {
    const refs = new Map<string, LocalMessageItem>();
    const stateBefore = this.serviceManager.store.getState();
    messageLocalItemIDs(stateBefore, messageID, 'snapshot refs').forEach(
      (localID) => {
        const localItem = stateBefore.allMessageItemsByID[localID];
        if (localItem && localItem.fullMessageID === messageID) {
          refs.set(localID, localItem);
        }
      }
    );
    return refs;
  }

  /**
   * Reports each shown item of `messageID` that the chat can't draw and now shows an
   * error for: one the last write or settle replaced, that is no longer streaming. A
   * reused local item was reported when it was written, so each version reports once. An
   * item whose only change is its native upsert error mark is the same version.
   *
   * Pass `false` for `reportErrors` when the settle is user-initiated (stop/cancel):
   * a malformed in-flight item that was never completed is not actionable host data.
   */
  private reportUndrawableItems(
    messageID: string,
    refsBefore: Map<string, LocalMessageItem>,
    reportErrors = true
  ) {
    if (!reportErrors) {
      return;
    }
    const state = this.serviceManager.store.getState();
    for (const localID of topLevelLocalIDsOf(
      state,
      messageID,
      'undrawable report'
    )) {
      const localItem = state.allMessageItemsByID[localID];
      if (
        localItem?.fullMessageID !== messageID ||
        refsBefore.get(localID) === localItem ||
        isOnlyUpsertErrorChange(refsBefore.get(localID), localItem) ||
        isItemStillStreaming(localItem)
      ) {
        continue;
      }
      // A new copy here is the upsert's, so this is the check it was built with.
      const missing = findDrawIssues(localItem.item);
      if (!missing.length) {
        continue;
      }
      const responseType = localItem.item.response_type;
      this.serviceManager.actions.errorOccurred({
        errorType: OnErrorType.RENDER,
        message: this.serviceManager.intl.formatMessage(
          { id: 'errors_upsertItemCannotDraw' },
          {
            responseType,
            messageID,
            missing: missing.join(', '),
          }
        ),
        otherData: {
          messageID,
          responseType,
          missing,
          item: cloneDeep(localItem.item),
        },
      });
    }
  }

  private captureUpsertEvent(
    messageID: string,
    result: MessageResponse,
    stamp: UpsertStamp
  ) {
    const { store } = this.serviceManager;
    const state = store.getState();
    const storedMessage = state.allMessagesByID[messageID] as MessageResponse;
    const ownsMessage = () => {
      const current = store.getState().allMessagesByID[
        messageID
      ] as MessageResponse;
      return stamp.eventMessage?.output
        ? current?.output === stamp.eventMessage.output
        : current === stamp.eventMessage;
    };
    if (!ownsMessage()) {
      return undefined;
    }
    const localItems: Record<string, LocalMessageItem> = {};
    messageLocalItemIDs(state, messageID, 'event capture').forEach(
      (localID) => {
        const item = state.allMessageItemsByID[localID];
        if (item?.fullMessageID === messageID) {
          localItems[localID] = item;
        }
      }
    );
    result.ui_state_internal = {
      ...result.ui_state_internal,
      ...storedMessage.ui_state_internal,
    };
    let shownPosition = 0;
    const itemPairs: [object, object][] = [];
    for (const entry of this.fanOutEntries(messageID, result, Infinity)) {
      if (entry.isHidden) {
        continue;
      }
      const position = shownPosition++;
      let localItem = entry.shownLocalItem;
      if (entry.index >= (stamp.eventHoldFromIndex ?? Infinity)) {
        const streamID = streamItemID(messageID, entry.item);
        const localID = streamID ?? stamp.originalLocalIDs?.[position];
        localItem = localItems[localID];
        if (!streamID && localItem && streamItemID(messageID, localItem.item)) {
          localItem = undefined;
        }
      }
      // Retained drawing fallbacks belong to older payloads, not this caller's item.
      if (localItem && isEqual(localItem.item, entry.item)) {
        itemPairs.push([localItem.item, entry.item]);
      }
    }
    const eventValues = captureMessageEvent(
      this.serviceManager,
      storedMessage,
      localItems,
      {
        message: result,
        localItems: eventLocalItems(
          storedMessage,
          result,
          localItems,
          itemPairs
        ),
      },
      () => !this.isStale(stamp, result.request_id) && ownsMessage()
    );
    return {
      ...eventValues,
      commit: () => {
        eventValues.commit((committed) => {
          stamp.eventMessage = committed as MessageResponse;
        });
      },
    };
  }

  /**
   * Phase 4: for each item of the upserted message, re-emit the `USER_DEFINED_RESPONSE`
   * slot and custom-footer slot. It walks `output.generic` rather than the rendered list
   * so that items the reducer leaves out ({@link isHiddenOutputItem}) still fire, as they
   * do for `addMessage`. A shown item is skipped when the reducer kept its
   * `LocalMessageItem` reference, and a hidden one when it is deep-equal to the item at
   * the same position before, so downstream slot accumulators don't churn for nothing.
   *
   * `firesEveryItem` turns the skip off. It is set on the write that settles the
   * message, the one that fires `receive` or the first `ERROR`, so every item hears its
   * final state, as `addMessage` gives every item its `COMPLETE` event. An item that
   * shows would often fire anyway, since settling rebuilds a streamed item, but a hidden
   * one has no streaming state to change.
   *
   * Only items from `fromIndex` up to `toIndex` in `output.generic` fire, so items held
   * back behind a pause fire when they are revealed. A `pause` item never fires.
   */
  private async fanOutChangedSlots(
    messageID: string,
    result: MessageResponse,
    nextState: MessageState,
    refsBefore: Map<string, LocalMessageItem>,
    previousMessage: MessageResponse | undefined,
    firesEveryItem: boolean,
    fromIndex: number,
    toIndex: number,
    stamp: UpsertStamp
  ): Promise<void> {
    const { actions: chatActions } = this.serviceManager;
    const isStale = () => this.isStale(stamp, result.request_id);
    if (isStale()) {
      return;
    }
    const skipsUnchanged: SkipsUnchanged | undefined = firesEveryItem
      ? undefined
      : { refsBefore, previousItems: previousMessage?.output?.generic ?? [] };

    const eventValues = this.captureUpsertEvent(messageID, result, stamp);
    if (!eventValues) {
      return;
    }
    try {
      for (const entry of this.fanOutEntries(messageID, result, toIndex)) {
        if (isStale()) {
          return;
        }
        const storedLocalItem =
          entry.index >= fromIndex
            ? this.localItemToFanOut(messageID, result, entry, skipsUnchanged)
            : undefined;
        if (storedLocalItem) {
          const localItem = entry.isHidden
            ? storedLocalItem
            : eventValues.localItems[storedLocalItem.ui_state.id];
          if (!localItem) {
            continue;
          }
          const nestedItems = entry.isHidden
            ? {
                ...eventValues.localItems,
                ...this.createHiddenNestedItems(localItem, result),
              }
            : eventValues.localItems;
          await chatActions.handleUserDefinedResponseItems(
            localItem,
            result,
            nextState,
            nestedItems,
            () => !isStale()
          );
          if (isStale()) {
            return;
          }
          await chatActions.handleCustomFooterSlot(
            localItem,
            result,
            () => !isStale()
          );
        }
      }
    } finally {
      eventValues.commit();
    }
  }

  /**
   * Pairs each item of the message before `toIndex`, pauses left out, with the local
   * item the reducer shows for it. Shown items are matched by their position among the
   * shown items, so a hidden item doesn't shift the ones after it.
   */
  private fanOutEntries(
    messageID: string,
    result: MessageResponse,
    toIndex: number
  ): FanOutEntry[] {
    const state = this.serviceManager.store.getState();
    const shownLocalItems = topLevelLocalIDsOf(state, messageID, 'fan-out')
      .map((id) => state.allMessageItemsByID[id])
      .filter((localItem) => localItem?.fullMessageID === messageID);
    let shownIndex = 0;

    return (result.output?.generic ?? [])
      .map((item, index) => ({ item, index }))
      .filter(({ item, index }) => index < toIndex && item && !isPause(item))
      .map(({ item, index }) => {
        const isHidden = isHiddenOutputItem(result, item);
        const shownLocalItem = isHidden
          ? undefined
          : shownLocalItems[shownIndex++];
        return { index, item, isHidden, shownLocalItem };
      });
  }

  /**
   * Returns the local item to fire one item's events with, or undefined to skip it. With
   * `skipsUnchanged` set, a shown item is skipped when the reducer kept its local item's
   * reference, and a hidden one when it is deep-equal to the item at its position before.
   */
  private localItemToFanOut(
    messageID: string,
    result: MessageResponse,
    { index, item, isHidden, shownLocalItem }: FanOutEntry,
    skipsUnchanged: SkipsUnchanged | undefined
  ): LocalMessageItem | undefined {
    if (!isHidden) {
      const isReused =
        shownLocalItem &&
        skipsUnchanged?.refsBefore.get(shownLocalItem.ui_state.id) ===
          shownLocalItem;
      return isReused ? undefined : shownLocalItem;
    }
    if (skipsUnchanged && isEqual(skipsUnchanged.previousItems[index], item)) {
      return undefined;
    }
    const localItem = outputItemToLocalItem(item, result);
    // A hidden item has no stored local item to lend it an id. A stable one keeps its
    // user-defined slot the same from one write to the next.
    localItem.ui_state.id =
      streamItemID(messageID, item) ?? `${messageID}-hidden-${index}`;
    return localItem;
  }

  private createHiddenNestedItems(
    localItem: LocalMessageItem,
    result: MessageResponse
  ): Record<string, LocalMessageItem> {
    if (findDrawIssues(localItem.item).length) {
      return {};
    }
    const nestedItems: LocalMessageItem[] = [];
    createLocalMessageItemsForNestedMessageItems(
      localItem,
      result,
      false,
      nestedItems,
      true
    );
    const stableIDs = new Map(
      nestedItems.map((nested, index) => [
        nested.ui_state.id,
        streamItemID(result.id, nested.item) ??
          `${localItem.ui_state.id}-nested-${index}`,
      ])
    );
    const replaceIDs = (ids: string[]) => ids?.map((id) => stableIDs.get(id));
    for (const item of [localItem, ...nestedItems]) {
      const uiState = item.ui_state;
      uiState.itemsLocalMessageItemIDs = replaceIDs(
        uiState.itemsLocalMessageItemIDs
      );
      uiState.bodyLocalMessageItemIDs = replaceIDs(
        uiState.bodyLocalMessageItemIDs
      );
      uiState.footerLocalMessageItemIDs = replaceIDs(
        uiState.footerLocalMessageItemIDs
      );
      uiState.gridLocalMessageItemIDs = uiState.gridLocalMessageItemIDs?.map(
        (row) => row.map(replaceIDs)
      );
    }
    for (const nested of nestedItems) {
      nested.ui_state.id = stableIDs.get(nested.ui_state.id);
    }
    return Object.fromEntries(
      nestedItems.map((nested) => [nested.ui_state.id, nested])
    );
  }

  /**
   * Phase 5: fire `receive` and finalize the streaming state that `MessageCoordinator`
   * owns. We call into `MessageCoordinator` here because a message reaching COMPLETE via
   * `upsertMessage` must clear the same streaming UI state that an `addMessage` /
   * `addMessageChunk` flow would have cleared on completion.
   */
  private async firePostReceiveAndFinalize(
    messageID: string,
    result: MessageResponse,
    stamp: UpsertStamp
  ): Promise<void> {
    const receiveEvent: BusEventReceive = {
      type: BusEventType.RECEIVE,
      data: result,
    };
    const eventValues = this.captureUpsertEvent(messageID, result, stamp);
    try {
      await this.serviceManager.fire(
        receiveEvent,
        () => !this.isStale(stamp, result.request_id)
      );
    } catch (error) {
      consoleError('upsertMessage: receive handler threw, continuing.', error);
    } finally {
      eventValues?.commit();
    }
    if (!this.isStale(stamp, result.request_id)) {
      this.serviceManager.messageCoordinator.finalizeStreamingMessage(
        messageID
      );
    }
  }
}

export { UpsertWorkflow };
