/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import isEqual from 'lodash-es/isEqual.js';
import { IncomingMessageService } from './inbound/IncomingMessageService';
import cloneDeepWith from 'lodash-es/cloneDeepWith.js';
import {
  captureMessageEvent,
  eventValueMapper,
} from '../../utils/messageEventOwnership';

import actions from '../../store/actions';
import {
  chunkHasDisplayableContent,
  FinalResponseChunk,
  resolveChunkContext,
} from '../../utils/streamingUtils';
import { consoleError, consoleWarn } from '../../utils/miscUtils';
import {
  ResolvablePromise,
  resolvablePromise,
} from '../../utils/resolvablePromise';
import {
  isStreamFinalResponse,
  isStreamPartialItem,
  isTyping,
  renderAsUserDefinedMessage,
  streamItemID,
} from '../../utils/messageUtils';
import { sleep } from '../../utils/lang/promiseUtils';
import {
  AddMessageOptions,
  MessageState,
} from '../../../types/config/MessagingConfig';
import {
  GenericItem,
  ItemStreamingMetadata,
  MessageResponse,
  PartialItemChunk,
  PartialOrCompleteItemChunk,
  PauseItem,
  StreamChunk,
} from '../../../types/messaging/Messages';
import { DeepPartial } from '../../../types/utilities/DeepPartial';
import { OnErrorType } from '../../../types/config/ErrorConfig';
import type { ServiceManager } from '../ServiceManager';
import { warn1xHistory } from '../../utils/history1xWarnings';
import { migrateItemFrom1x } from '../../schema/migrateHistoryFrom1x';

interface RequestChunkErrors {
  restartGeneration: number;
  formattingErrors: Set<unknown>;
  reportedErrors: Set<unknown>;
}

class ChunkWorkflow {
  private readonly incomingMessageService = new IncomingMessageService();

  private serviceManager: ServiceManager;

  // A sender can still await chunks after its response advances the send queue.
  private pendingSendErrors = new Map<string, RequestChunkErrors>();

  trackRequestErrors(requestID: string, signal: AbortSignal) {
    const tracking: RequestChunkErrors = {
      restartGeneration: this.restartGeneration,
      formattingErrors: new Set(),
      reportedErrors: new Set(),
    };
    const finish = () => {
      if (this.pendingSendErrors.get(requestID) === tracking) {
        this.pendingSendErrors.delete(requestID);
      }
      signal.removeEventListener('abort', finish);
    };
    if (!signal.aborted) {
      this.pendingSendErrors.set(requestID, tracking);
      signal.addEventListener('abort', finish, { once: true });
    }
    return { ...tracking, finish };
  }

  /**
   * Queue of received chunks.
   */
  private chunkQueue: {
    chunk: StreamChunk;
    messageID?: string;
    requestID?: string;
    requestErrors?: RequestChunkErrors;
    isCurrent: () => boolean;
    options: AddMessageOptions;
    chunkPromise: ResolvablePromise<void>;
    restartGeneration: number;
  }[] = [];

  /**
   * Tracks the current restart generation. Incremented each time
   * `bumpRestartGeneration()` is called so stale chunks from a previous
   * conversation can be detected and discarded.
   */
  private restartGeneration = 0;

  /**
   * Maps message IDs to the generation they were created in. Used to filter
   * out chunks from messages started before a restart.
   */
  private messageGenerations = new Map<string, number>();

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /**
   * Increments the restart generation counter. Called by `restartConversation`
   * so any in-flight chunks from the previous conversation are discarded.
   */
  bumpRestartGeneration() {
    this.restartGeneration++;
  }

  /**
   * Waits out a "pause" item, with the typing indicator up for the duration when the pause
   * asks for it.
   *
   * @param pause The pause item.
   * @param initialRestartCount The restart count when the message arrived. A restart
   * during the pause resets the indicator itself, so it is not lowered again.
   */
  async waitForPause(pause: PauseItem, initialRestartCount: number) {
    const coordinator = this.serviceManager.messageCoordinator;
    const showIsTyping = isTyping(pause);
    if (showIsTyping) {
      coordinator.changeMessageLoadingCounter(1);
    }

    await sleep(pause.time);

    if (
      showIsTyping &&
      initialRestartCount === this.serviceManager.restartCount
    ) {
      coordinator.changeMessageLoadingCounter(-1);
    }
  }

  /**
   * Receives a chunk from a stream.
   */
  async receiveChunk(
    chunk: StreamChunk,
    messageID?: string,
    options: AddMessageOptions = {}
  ) {
    const restartGeneration = this.restartGeneration;
    const requestID = isStreamFinalResponse(chunk)
      ? chunk.final_response.request_id
      : chunk.streaming_metadata?.request_id;
    if (
      this.serviceManager.messageCoordinator.isRequestFromPreviousConversation(
        requestID
      )
    ) {
      return;
    }
    const { messageID: extractedMessageID } = resolveChunkContext(
      chunk,
      messageID
    );
    const lifecycle = this.serviceManager.messageCoordinator;
    // After the user stops a request or the host fails its turn, its own response still takes its
    // closing complete_item and final_response, but no more partial content. After a failed send,
    // its own response still takes every chunk.
    if (
      requestID &&
      lifecycle.isRequestStopped(requestID) &&
      ((isStreamPartialItem(chunk) && lifecycle.dropsLatePartials(requestID)) ||
        !lifecycle.isResponseOwnedByRequest(extractedMessageID, requestID))
    ) {
      return;
    }
    if (this.shouldSkipChunkDueToGeneration(extractedMessageID)) {
      return;
    }

    const write =
      this.serviceManager.messageCoordinator.trackIncomingWrite(
        extractedMessageID
      );
    try {
      this.serviceManager.messageCoordinator.messageLoadingManager.end();
      if (!write.isCurrent()) {
        return;
      }

      if (isStreamPartialItem(chunk)) {
        this.serviceManager.messageCoordinator.markCurrentMessageAsStreaming(
          extractedMessageID,
          chunk.partial_item?.streaming_metadata?.id
        );

        this.serviceManager.messageCoordinator.markIncomingStreaming(
          extractedMessageID || undefined
        );

        if (extractedMessageID) {
          this.serviceManager.messageCoordinator.announceStreamStarts(
            extractedMessageID,
            {
              hasReasoning: Boolean(
                chunk.partial_response?.message_options?.reasoning
              ),
              hasDisplayableContent: chunkHasDisplayableContent(chunk),
              responseUserProfile:
                chunk.partial_response?.message_options?.response_user_profile,
            }
          );
        }
      }

      const ownerRequestID =
        requestID ??
        this.serviceManager.messageCoordinator.inboundStreaming.getStreamingMeta(
          extractedMessageID
        )?.requestId ??
        this.serviceManager.messageCoordinator.currentRequestID;
      const tracking = this.pendingSendErrors.get(ownerRequestID);
      const chunkPromise = resolvablePromise();
      this.chunkQueue.push({
        chunk,
        messageID,
        requestID: ownerRequestID,
        requestErrors:
          tracking?.restartGeneration === restartGeneration
            ? tracking
            : undefined,
        options,
        chunkPromise,
        restartGeneration,
        isCurrent: write.isCurrent,
      });
      if (this.chunkQueue.length === 1) {
        this.processChunkQueue();
      }
      return await chunkPromise;
    } finally {
      write.release();
    }
  }

  async processChunkQueue() {
    const {
      chunk,
      options,
      chunkPromise,
      restartGeneration,
      requestID,
      requestErrors,
      isCurrent: isWriteCurrent,
    } = this.chunkQueue[0];
    const { store, restartCount: initialRestartCount } = this.serviceManager;
    const isCurrent = () =>
      isWriteCurrent() &&
      restartGeneration === this.restartGeneration &&
      initialRestartCount === this.serviceManager.restartCount;
    let messageID: string | undefined;
    let terminalConversationFailure = false;

    const runCoreOperation = <T>(operation: () => T) => {
      try {
        return operation();
      } catch (error) {
        terminalConversationFailure = true;
        throw error;
      }
    };

    try {
      const context = resolveChunkContext(chunk, this.chunkQueue[0].messageID);
      ({ messageID } = context);
      const { item, isCompleteItem, isPartialItem } = context;
      if (!isCurrent()) {
        this.advanceChunkQueue(chunkPromise);
        return;
      }

      if (messageID && (isPartialItem || isCompleteItem)) {
        runCoreOperation(() =>
          this.serviceManager.messageCoordinator.responseStreaming(
            messageID,
            undefined,
            requestID
          )
        );
      }

      if (messageID && isStreamFinalResponse(chunk) && isCurrent()) {
        runCoreOperation(() =>
          this.serviceManager.messageCoordinator.responseReceived(
            messageID,
            undefined,
            requestID
          )
        );
      }
      if (!isCurrent()) {
        this.advanceChunkQueue(chunkPromise);
        return;
      }
      const cancellationID =
        messageID ??
        this.serviceManager.messageCoordinator.inboundStreaming
          .streamingMessageID ??
        '';
      if (
        isPartialItem &&
        !this.serviceManager.messageCoordinator.isRequestStopped(requestID) &&
        !this.serviceManager.messageCoordinator.isResponseStopped(
          cancellationID
        )
      ) {
        runCoreOperation(() =>
          this.serviceManager.messageCoordinator.updateStreamingCancellation(
            cancellationID,
            (chunk as PartialItemChunk).partial_item?.streaming_metadata
              ?.cancellable
          )
        );
      }

      if (!isCurrent()) {
        this.advanceChunkQueue(chunkPromise);
        return;
      }
      if (messageID) {
        runCoreOperation(() =>
          store.dispatch(actions.setActiveResponseId(messageID))
        );
      }

      if (!isCurrent()) {
        this.advanceChunkQueue(chunkPromise);
        return;
      }
      if (isCompleteItem || isPartialItem) {
        let ownedItem: DeepPartial<GenericItem>;
        try {
          ownedItem = await this.commitStreamingChunk(
            chunk as PartialOrCompleteItemChunk,
            messageID,
            item,
            isCompleteItem,
            isCurrent,
            requestID
          );
        } catch (error) {
          terminalConversationFailure = true;
          throw error;
        }
        if (isCurrent()) {
          await this.notifyStreamingChunk(
            chunk as PartialOrCompleteItemChunk,
            messageID,
            item,
            ownedItem,
            isCurrent
          );
        }
      } else if (isStreamFinalResponse(chunk)) {
        await this.handleFinalResponseChunk(
          chunk,
          messageID,
          options,
          isCurrent
        );
        if (messageID && isCurrent()) {
          runCoreOperation(() =>
            this.serviceManager.messageCoordinator.finalizeStreamingMessage(
              messageID
            )
          );
        }
      }

      if (isCurrent()) {
        runCoreOperation(() =>
          this.resetStopStreamingAtFinalResponse(chunk, messageID)
        );
      }

      this.advanceChunkQueue(chunkPromise);
    } catch (error) {
      // Callback errors can outlive response routing; formatting does not suppress reports.
      this.pendingSendErrors.forEach(({ formattingErrors }) => {
        formattingErrors.add(error);
      });
      consoleError('Error processing stream chunk', error);
      if (!isCurrent()) {
        this.advanceChunkQueue(chunkPromise, { error });
        return;
      }
      const responseID = messageID
        ? this.serviceManager.messageCoordinator.inboundStreaming.resolveResponseId(
            messageID
          )
        : undefined;
      if (responseID) {
        this.serviceManager.messageCoordinator.markStreamingResponseError(
          responseID
        );
      }
      if (terminalConversationFailure) {
        requestErrors?.reportedErrors.add(error);
        this.failConversation(requestID, messageID, error);
      }
      this.advanceChunkQueue(chunkPromise, { error });
    }
  }

  /**
   * Fails the conversation for a chunk the chat couldn't process, and reports
   * it. The error names the response's request, and has no `messageID` when
   * there is none, such as a chunk the host added on its own.
   */
  private failConversation(
    requestID: string | undefined,
    responseID: string | undefined,
    error: unknown
  ) {
    const { messageCoordinator } = this.serviceManager;
    const ownerID =
      requestID ??
      (responseID && messageCoordinator.responseRequestID(responseID));
    const chunkError = {
      errorType: OnErrorType.MESSAGE_COMMUNICATION,
      message: 'The chat could not process a streamed response.',
      otherData: error,
      ...(ownerID && { messageID: ownerID }),
    };
    messageCoordinator.fail(
      chunkError,
      messageCoordinator.currentGeneration,
      requestID ?? responseID
    );
    this.serviceManager.actions.errorOccurred(chunkError);
  }

  private shouldSkipChunkDueToGeneration(messageID: string | undefined) {
    const inboundStreaming =
      this.serviceManager.messageCoordinator.inboundStreaming;
    if (
      messageID &&
      inboundStreaming &&
      !inboundStreaming.validateChunkGeneration(
        messageID,
        this.messageGenerations,
        this.restartGeneration
      )
    ) {
      return true;
    }
    return false;
  }

  private async commitStreamingChunk(
    chunk: PartialOrCompleteItemChunk,
    messageID: string | undefined,
    item: DeepPartial<GenericItem> | undefined,
    isCompleteItem: boolean,
    isCurrent: () => boolean,
    requestID?: string
  ) {
    if (isCompleteItem) {
      this.warnIfMissingCompleteItemStreamingId(messageID, item);
    }
    if (!messageID) {
      return undefined;
    }
    const migratedItem = migrateItemFrom1x(item);
    if (migratedItem !== item) {
      warn1xHistory(this.serviceManager, true);
    }
    const { ownedItem, ownedChunk } =
      this.incomingMessageService.prepareChunkValues(chunk, migratedItem);
    await this.serviceManager.messageCoordinator.upsertMessage(
      messageID,
      MessageState.STREAMING,
      (prev) =>
        this.incomingMessageService.applyChunkData(
          prev,
          ownedChunk,
          messageID,
          prev === null || prev === undefined ? Date.now() : undefined
        ),
      {
        origin: 'chunk',
        chunk: { item: ownedItem, isComplete: isCompleteItem, requestID },
        isCurrent,
      }
    );
    return ownedItem;
  }

  private async notifyStreamingChunk(
    chunk: PartialOrCompleteItemChunk,
    messageID: string | undefined,
    item: DeepPartial<GenericItem> | undefined,
    ownedItem: DeepPartial<GenericItem> | undefined,
    isCurrent: () => boolean
  ) {
    if (!messageID || !item) {
      return;
    }
    const { store } = this.serviceManager;
    const id = streamItemID(messageID, ownedItem);
    const stored = store.getState();
    const localItem = stored.allMessageItemsByID[id];
    const message = stored.allMessagesByID[messageID];
    const event =
      renderAsUserDefinedMessage(item) && localItem && message
        ? captureMessageEvent(
            this.serviceManager,
            message,
            { [id]: localItem },
            {
              message,
              localItems: {
                [id]: cloneDeepWith(
                  localItem,
                  eventValueMapper(ownedItem, item)
                ),
              },
            },
            isCurrent
          )
        : undefined;
    try {
      await this.serviceManager.messageCoordinator.handleUserDefinedResponseItemsChunk(
        messageID,
        chunk,
        item,
        isCurrent
      );
    } finally {
      event?.commit();
    }
  }

  private async handleFinalResponseChunk(
    chunk: FinalResponseChunk,
    messageID: string | undefined,
    options: AddMessageOptions,
    isCurrent: () => boolean
  ) {
    this.warnIfMissingFinalResponseStreamingIds(
      messageID,
      chunk.final_response
    );
    const finalResponse = this.maybePatchFinalResponseItemIds(
      messageID,
      chunk.final_response
    );
    await this.serviceManager.messageCoordinator.receive(
      finalResponse,
      options.isLatestWelcomeNode,
      null,
      'chunk',
      isCurrent
    );
  }

  private warnIfMissingCompleteItemStreamingId(
    messageID: string | undefined,
    item: DeepPartial<GenericItem> | undefined
  ) {
    if (!item || item.streaming_metadata?.id) {
      return;
    }
    const idLabel = messageID ? ` for message "${messageID}"` : '';
    consoleWarn(
      `complete_item${idLabel} is missing streaming_metadata.id. ` +
        'Include streaming_metadata.id to preserve item identity and avoid remounts.'
    );
  }

  private warnIfMissingFinalResponseStreamingIds(
    messageID: string | undefined,
    response: MessageResponse
  ) {
    if (!messageID || !response?.output?.generic?.length) {
      return;
    }
    const state = this.serviceManager.store.getState();
    const { localMessageIDs } = state.assistantMessageState;
    const { allMessageItemsByID } = state;
    const hasStreamedItems = localMessageIDs.some(
      (localMessageID) =>
        allMessageItemsByID[localMessageID]?.fullMessageID === messageID
    );
    if (!hasStreamedItems) {
      return;
    }
    const missingCount = response.output.generic.filter(
      (item) => !item?.streaming_metadata?.id
    ).length;
    if (missingCount > 0) {
      consoleWarn(
        `final_response for message "${messageID}" contains ${missingCount} item(s) ` +
          'without streaming_metadata.id. If this response was streamed, include streaming_metadata.id ' +
          'for streamed items to preserve identity and avoid remounts.'
      );
    }
  }

  private maybePatchFinalResponseItemIds(
    messageID: string | undefined,
    response: MessageResponse
  ): MessageResponse {
    if (!messageID || !response?.output?.generic?.length) {
      return response;
    }

    const state = this.serviceManager.store.getState();
    const responseItems = response.output.generic;
    const existingItems = state.assistantMessageState.localMessageIDs
      .map((localMessageID) => state.allMessageItemsByID[localMessageID])
      .filter(
        (localMessage) =>
          localMessage && localMessage.fullMessageID === messageID
      )
      .map((localMessage) => localMessage.item);

    if (!existingItems.length) {
      return response;
    }

    if (existingItems.length !== responseItems.length) {
      return response;
    }

    const normalizeItem = (item: GenericItem) => {
      if (!item) {
        return item;
      }
      const { streaming_metadata: _streamingMetadata, ...rest } =
        item as GenericItem & { streaming_metadata?: ItemStreamingMetadata };
      return rest;
    };

    const itemsMatch = existingItems.every((existingItem, index) =>
      isEqual(normalizeItem(existingItem), normalizeItem(responseItems[index]))
    );

    if (!itemsMatch) {
      return response;
    }

    let didPatch = false;
    const nextItems = responseItems.map((item, index) => {
      const existingId = existingItems[index]?.streaming_metadata?.id;
      if (!existingId || item?.streaming_metadata?.id) {
        return item;
      }
      didPatch = true;
      return {
        ...item,
        streaming_metadata: {
          ...(item.streaming_metadata ?? {}),
          id: existingId,
        },
      };
    });

    if (!didPatch) {
      return response;
    }

    return {
      ...response,
      output: {
        ...response.output,
        generic: nextItems,
      },
    };
  }

  /**
   * Ends the stop button's run for a chunk reply at its `final_response`. A
   * `complete_item` ends one item while later items can still stream, so it
   * leaves the button, and the reply's `cancellable: false` mark, as they are.
   */
  private resetStopStreamingAtFinalResponse(
    chunk: StreamChunk,
    messageID?: string
  ) {
    if (isStreamFinalResponse(chunk)) {
      this.serviceManager.messageCoordinator.clearStreamingCancellation(
        messageID ??
          this.serviceManager.messageCoordinator.inboundStreaming
            .streamingMessageID ??
          ''
      );
      this.serviceManager.messageCoordinator.hideStopStreamingButtonIfNoUpsertStreaming();
    }
  }

  private advanceChunkQueue(
    chunkPromise: ResolvablePromise<void>,
    failure?: { error: unknown }
  ) {
    this.chunkQueue.shift();
    if (failure) {
      chunkPromise.doReject(failure.error);
    } else {
      chunkPromise.doResolve();
    }
    if (this.chunkQueue[0]) {
      this.processChunkQueue();
    }
  }
}

export { ChunkWorkflow };
