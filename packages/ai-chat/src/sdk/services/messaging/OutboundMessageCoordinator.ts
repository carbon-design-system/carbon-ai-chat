/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { outgoingMessageService } from './outbound/OutgoingMessageService';
import actions from '../../store/actions';
import { MessageLoadingManager } from '../../utils/messageServiceUtils';
import { MessageErrorState } from '../../../types/messaging/LocalMessageItem';
import {
  MessageInputType,
  MessageRequest,
  MessageResponse,
} from '../../../types/messaging/Messages';
import {
  CancellationReason,
  CustomSendMessageOptions,
} from '../../../types/config/MessagingConfig';
import { OnErrorType } from '../../../types/config/ErrorConfig';
import { PublicConfigMessaging } from '../../../types/config/PublicConfigMessaging';
import { ServiceManager } from '../ServiceManager';
import { PendingMessageRequest } from './pendingRequestTypes';
import { consoleError, debugLog } from '../../utils/miscUtils';
import {
  BusEventSend,
  BusEventType,
  MessageSendSource,
} from '../../../types/events/eventBusTypes';
import { ChatInstance } from '../../../types/instance/ChatInstance';

type CustomSendMessageFn = (
  message: MessageRequest<any>,
  options: CustomSendMessageOptions,
  instance: ChatInstance
) => void | Promise<void>;

function getSendErrorText(error: unknown, processingError: boolean): string {
  if (processingError) {
    return error instanceof Error
      ? error.message
      : 'The chat could not process the message chunk.';
  }
  if (error instanceof Error) {
    return error.message || 'There was an unidentified error.';
  }
  return (
    (error && (typeof error === 'string' ? error : JSON.stringify(error))) ||
    'There was an unidentified error.'
  );
}

/**
 * Handles outbound send lifecycle concerns: error states, cancellation, and queue advancement.
 * Retries are expected to be handled by customSendMessage upstream.
 */
class OutboundMessageCoordinator {
  private outgoing = outgoingMessageService;

  constructor(
    private serviceManager: ServiceManager,
    private messageLoadingManager: MessageLoadingManager,
    private setMessageErrorState: (
      pendingRequest: PendingMessageRequest,
      errorState: MessageErrorState
    ) => void,
    private getCurrent: () => PendingMessageRequest | null,
    private moveToNextQueueItem: () => void,
    private processSuccess: (
      current: PendingMessageRequest,
      received?: MessageResponse
    ) => Promise<void>,
    private getMessagingConfig: () => PublicConfigMessaging,
    private finishStreamingResponse: (
      pendingRequest: PendingMessageRequest
    ) => void,
    private registerRequestGeneration: (
      requestID: string,
      restartGeneration: number
    ) => void,
    private hideStopStreamingButtonIfNoUpsertStreaming: () => void
  ) {}

  /**
   * Process a message returned from the assistant send path with an error. Custom senders handle retries upstream;
   * we mark this attempt as failed and advance the queue.
   */
  async processError(
    pendingRequest: PendingMessageRequest,
    resultText: string,
    reportSendError = true
  ) {
    const { timeFirstRequest, timeLastRequest, isProcessed } = pendingRequest;

    // If this message was already invalidated, don't do anything.
    if (isProcessed) {
      return;
    }

    pendingRequest.trackData.lastRequestTime = Date.now() - timeLastRequest;
    pendingRequest.trackData.totalRequestTime = Date.now() - timeFirstRequest;

    const { messageCoordinator } = this.serviceManager;
    const messageID = pendingRequest.message.id;
    const sendError = {
      errorType: OnErrorType.MESSAGE_COMMUNICATION,
      message: 'An error occurred sending a message',
      otherData: resultText,
      messageID,
    };
    // An error that was already reported, such as a failed chunk, stays the one state.error holds.
    messageCoordinator.fail(
      (!reportSendError && messageCoordinator.errorForRequest(messageID)) ||
        sendError,
      pendingRequest.generation
    );
    if (reportSendError) {
      this.serviceManager.actions.errorOccurred(sendError);
    }

    // A `customSendMessage` that throws mid-stream never sends a closing chunk, so settle
    // the items it had streamed — only if that stream belongs to this request, since a
    // host can still be streaming a response to an earlier one.
    const { inboundStreaming } = this.serviceManager.messageCoordinator;
    const { streamingMessageID } = inboundStreaming;
    const streamingMeta =
      streamingMessageID &&
      inboundStreaming.getStreamingMeta(streamingMessageID);
    if (
      streamingMeta &&
      streamingMeta.requestId === pendingRequest.message.id
    ) {
      this.serviceManager.store.dispatch(
        actions.endMessageStreaming(streamingMessageID)
      );
    }

    this.serviceManager.messageCoordinator.endIncomingStreamingForRequest(
      pendingRequest.message.id,
      pendingRequest.generation
    );

    // Hide stop streaming button if visible. This hid unconditionally before
    // `upsertMessage` existed, so it still ignores chunk streams; only a running upsert
    // stream keeps the button up.
    this.hideStopStreamingButtonIfNoUpsertStreaming();

    this.rejectFinalErrorOnMessage(pendingRequest, resultText);
  }

  /**
   * Fails a request whose `pre:send` or `send` handler threw, before it reached `customSendMessage`. The request
   * fails like a rejected send, but the conversation doesn't read `error`, and `send()` rejects with the handler's
   * own error. A welcome request is the exception: its failure reads `error`, as a rejected welcome send does, and
   * hydration reports no second error for it.
   */
  processHandlerError(pendingRequest: PendingMessageRequest, error: unknown) {
    if (pendingRequest.isProcessed) {
      return;
    }

    const resultText = getSendErrorText(error, false);
    const handlerError = {
      errorType: OnErrorType.MESSAGE_COMMUNICATION,
      message: 'An error occurred sending a message',
      otherData: resultText,
    };
    if (pendingRequest.source === MessageSendSource.WELCOME_REQUEST) {
      this.serviceManager.messageCoordinator.fail(
        { ...handlerError, messageID: pendingRequest.message.id },
        pendingRequest.generation
      );
    }
    this.serviceManager.actions.errorOccurred(handlerError);
    this.rejectFinalErrorOnMessage(pendingRequest, resultText, true, error);
  }

  /**
   * Marks a message as failed and rejects its send with `rejection`, an `Error` with the result text by default.
   * `markFailed: false` rejects and settles the request without marking it, for a turn whose responses show the
   * failure instead.
   */
  rejectFinalErrorOnMessage(
    pendingRequest: PendingMessageRequest,
    resultText = 'An undefined error occurred trying to send your message.',
    markFailed = true,
    rejection: unknown = new Error(resultText)
  ) {
    const { sendMessagePromise } = pendingRequest;

    // At this point we've failed; mark the message accordingly.
    if (markFailed) {
      this.setMessageErrorState(pendingRequest, MessageErrorState.FAILED);
    }

    // After updating the error state get the message from the pendingRequest since it has potentially been updated by
    // setting the error state.
    const { message } = pendingRequest;

    // No need to call this if it's an event message or a welcome node request.
    if (
      pendingRequest === this.getCurrent() &&
      message.input.message_type !== MessageInputType.EVENT
    ) {
      this.messageLoadingManager.end();
    }

    // Reject the promise that lets the original caller who sent the message know that the message failed to be sent.
    this.finishStreamingResponse(pendingRequest);
    sendMessagePromise.doReject(rejection);
    pendingRequest.isProcessed = true;
    this.serviceManager.messageCoordinator.requestFinished(
      pendingRequest.message.id,
      pendingRequest.generation
    );

    if (pendingRequest === this.getCurrent()) {
      // Move on to next item in queue.
      this.moveToNextQueueItem();
    }
  }

  /**
   * Settles a canceled request. A request with no reply yet, unless it's silent, is marked cancelled, and a stop by
   * the user announces it.
   */
  resolveCancelledMessage(
    pendingRequest: PendingMessageRequest,
    reason?: string
  ) {
    const { sendMessagePromise, message } = pendingRequest;

    this.setMessageErrorState(pendingRequest, MessageErrorState.NONE);

    const { store, messageCoordinator } = this.serviceManager;
    // Stop settles native streams before this runs, but retains their owner, so a finished reply counts too.
    const hasResponse = Object.keys(store.getState().allMessagesByID).some(
      (id) => messageCoordinator.isResponseOwnedByRequest(id, message.id)
    );
    if (!hasResponse && !pendingRequest.requestOptions.silent) {
      this.markCancelled(pendingRequest, reason);
    }

    if (
      pendingRequest === this.getCurrent() &&
      message.input.message_type !== MessageInputType.EVENT
    ) {
      this.messageLoadingManager.end();
    }

    // Hide stop streaming button if visible. This hid unconditionally before
    // `upsertMessage` existed, so it still ignores chunk streams; only a running upsert
    // stream keeps the button up.
    this.hideStopStreamingButtonIfNoUpsertStreaming();

    sendMessagePromise.doResolve();
    pendingRequest.isProcessed = true;
    this.serviceManager.messageCoordinator.requestFinished(
      pendingRequest.message.id,
      pendingRequest.generation
    );

    if (pendingRequest === this.getCurrent()) {
      this.moveToNextQueueItem();
    }
  }

  /**
   * Writes `history.cancelled` on the request and announces the notice when the user stopped it.
   */
  private markCancelled(
    pendingRequest: PendingMessageRequest,
    reason?: string
  ) {
    const { store, messageCoordinator } = this.serviceManager;
    const { id } = pendingRequest.message;
    store.dispatch(actions.mergeMessageHistory(id, { cancelled: true }));
    const stored = store.getState().allMessagesByID[id];
    if (!stored) {
      // Nothing is drawn for a request that is no longer stored.
      return;
    }
    pendingRequest.message = stored as MessageRequest<any>;
    if (reason === CancellationReason.STOP_STREAMING) {
      messageCoordinator.announce({ messageID: 'messages_requestCancelled' });
    }
  }

  /**
   * Sends the message using the provided customSendMessage and handles success/error flow.
   */
  async send(
    current: PendingMessageRequest,
    customSendMessage: CustomSendMessageFn,
    startLoading: (() => void) | null
  ) {
    current.timeLastRequest = Date.now();

    if (current.isProcessed) {
      return;
    }

    const { messageCoordinator } = this.serviceManager;
    const {
      formattingErrors: chunkErrors,
      reportedErrors,
      finish,
    } = messageCoordinator.trackChunkRequestErrors(
      current.message.id,
      current.sendMessageController.signal
    );
    try {
      // We may update the timezone and locale on this message so we need to clone it and then update the store with
      // the new object.
      const message = this.outgoing.copyRequest(current.message);
      current.message = message;
      this.serviceManager.store.dispatch(actions.updateMessage(message));
      const customSendMessageRequest = this.outgoing.copyRequest(message);
      // AbortController was already created when message was added to queue
      debugLog('Called customSendMessage', message);
      const busEventSend: BusEventSend = {
        type: BusEventType.SEND,
        data: customSendMessageRequest,
        source: current.source,
      };
      startLoading?.();

      // Show stop button immediately if configured to do so (but not for EVENT messages)
      const messagingConfig = this.getMessagingConfig();
      if (
        messagingConfig.showStopButtonImmediately &&
        message.input.message_type !== MessageInputType.EVENT
      ) {
        const { store } = this.serviceManager;
        const stopStreamingState =
          store.getState().assistantInputState.stopStreamingButtonState;
        // Only show if not already visible
        if (!stopStreamingState.isVisible) {
          store.dispatch(actions.setStopStreamingButtonVisible(true));
        }
        // Apply disablement from any other in-flight non-cancellable stream.
        this.serviceManager.messageCoordinator.updateStreamingCancellation(
          message.id
        );
      }

      this.registerRequestGeneration(message.id, current.restartGeneration);
      if (!customSendMessage) {
        throw new Error(
          "The chat can't send this message because messaging.customSendMessage isn't set. Set it to send messages to your assistant."
        );
      }
      await Promise.resolve(
        customSendMessage(
          customSendMessageRequest,
          {
            signal: current.sendMessageController.signal,
            silent: current.requestOptions.silent,
            busEventSend: busEventSend,
          },
          this.serviceManager.instance
        )
      );
      await this.processSuccess(current, null);
    } catch (error) {
      consoleError('An error occurred while sending a message', error);
      const processingError = chunkErrors.has(error);
      const resultText = getSendErrorText(error, processingError);
      this.processError(current, resultText, !reportedErrors.has(error));
    } finally {
      finish();
    }
  }
}

export { OutboundMessageCoordinator };
