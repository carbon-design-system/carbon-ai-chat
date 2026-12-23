/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import { outgoingMessageService } from './outbound/OutgoingMessageService';
import actions from '../../store/actions';
import {
  selectInputState,
  selectIsInputToHumanAgent,
} from '../../store/selectors';
import {
  addDefaultsToMessage,
  getLastAssistantResponseWithContext,
  THREAD_ID_MAIN,
} from '../../utils/messageUtils';
import { consoleError } from '../../utils/miscUtils';
import { deepFreezeCopy } from '../../utils/lang/objectUtils';
import { assertNoInFlightUpload } from './assertNoInFlightUpload';
import type { MessagePresentationPort } from './presentationPort';
import {
  BusEventType,
  MessageSendSource,
} from '../../../types/events/eventBusTypes';
import {
  MessageInputType,
  MessageRequest,
  MessageResponseTypes,
  StructuredData,
} from '../../../types/messaging/Messages';
import { SendOptions } from '../../../types/instance/ChatInstance';
import type { ServiceManager } from '../ServiceManager';

const outgoing = outgoingMessageService;

/**
 * Per-chat send ordering. `sendStartingHydration` is the hydration a send started, and a promise that settles once
 * that send is in the queue (or has failed). Sends made while that hydration runs wait on `queued` instead of the
 * hydration, so they queue after it, in call order.
 */
interface SendOrder {
  sendStartingHydration: {
    hydration: Promise<void>;
    queued: Promise<void>;
  } | null;
  /**
   * The input's pending structured data a send merged and holds while its `pre:send` handlers run, so a send made
   * meanwhile doesn't merge it too.
   */
  claimedPendingData?: StructuredData;
  /** The last error a `pre:send` gate failed with. The gate logged it, so a caller that logs failures skips it. */
  reportedGateFailure?: { error: unknown };
}

/** What a send took from the input: the parts it clears once its `pre:send` handlers accept. */
interface InputDataClaim {
  pending: StructuredData | undefined;
  manual: StructuredData | undefined;
  uploadIDs: string[];
}

async function coordinateSend(
  serviceManager: ServiceManager,
  presentation: MessagePresentationPort | undefined,
  order: SendOrder,
  message: MessageRequest | string,
  source: MessageSendSource,
  options: SendOptions = {},
  ignoreHydration = false
) {
  const { store } = serviceManager;
  assertNoInFlightUpload(store.getState());
  const useBuiltInData = !(presentation?.hasCustomPromptLine() ?? false);

  const { submitted, claim } = prepareRequest(
    serviceManager,
    order,
    message,
    options,
    useBuiltInData
  );
  const { hydrationService } = serviceManager;
  let releaseLaterSends = () => {};
  let sending: Promise<void>;
  try {
    const accepted = await gatePreSend(
      serviceManager,
      order,
      submitted,
      source
    );
    if (!accepted) {
      return;
    }
    // An upload can begin while the handlers run. Reject before any effect, so the input keeps what it holds.
    assertNoInFlightUpload(store.getState());

    presentation?.announceSending();
    presentation?.requestComposerFocus();

    // Clear any currently active response while awaiting the next one (even before hydration).
    store.dispatch(actions.setActiveResponseId(null));

    presentation?.closeHomeScreenIfOpen();
    presentation?.closeResponsePanelIfOpen();

    if (hydrationService.hydrationPromise || ignoreHydration) {
      if (!ignoreHydration) {
        // A send made while the hydration that an earlier send started is running queues after that send.
        const starter = order.sendStartingHydration;
        const queueAfterStarter =
          starter?.hydration === hydrationService.hydrationPromise &&
          hydrationService.isHydrating;
        await (queueAfterStarter
          ? starter.queued
          : hydrationService.hydrationPromise);
      }
    } else {
      // If no hydration has started, then we need to start the hydration and use this message as the alternate for
      // the welcome node.
      presentation?.closeHomeScreen();
      const hydrated = hydrationService.hydrateChat(accepted, options);
      let resolveQueued: () => void;
      const starter = {
        hydration: hydrationService.hydrationPromise,
        queued: new Promise<void>((resolve) => {
          resolveQueued = resolve;
        }),
      };
      order.sendStartingHydration = starter;
      releaseLaterSends = () => {
        if (order.sendStartingHydration === starter) {
          order.sendStartingHydration = null;
        }
        resolveQueued();
      };
      await hydrated;
    }

    // Re-check: an upload can begin while hydration is awaited above, and the
    // message would otherwise go out without that file's contributed data.
    assertNoInFlightUpload(store.getState());

    // Cleared only now, so a send that rejects above leaves the input as it was.
    if (claim) {
      clearClaimedInputData(serviceManager, claim);
    }

    // `doSend` queues the message before its first await.
    sending = doSend(
      serviceManager,
      message,
      submitted,
      accepted,
      source,
      options
    );
  } finally {
    // Held until the send clears it, so a send made meanwhile doesn't take the same data.
    if (claim?.pending && order.claimedPendingData === claim.pending) {
      order.claimedPendingData = undefined;
    }
    releaseLaterSends();
  }
  await sending;
}

/**
 * Builds the request the chat would send, on its own copy, with no effect on the chat: defaults, the pending
 * structured data the input holds, and the silent flag. Returns what it took from the input, so the send clears
 * only that. Pending data another send holds while its `pre:send` handlers run is left for that send.
 */
function prepareRequest(
  serviceManager: ServiceManager,
  order: SendOrder,
  message: MessageRequest | string,
  options: SendOptions,
  useBuiltInData: boolean
) {
  const state = serviceManager.store.getState();
  const submitted =
    typeof message === 'string'
      ? outgoing.prepareTextRequest(
          message,
          uuid(),
          Date.now(),
          THREAD_ID_MAIN,
          MessageInputType.TEXT
        )
      : outgoing.copyRequest(message);

  addDefaultsToMessage(submitted);
  // A reply with context belongs to the main thread, so the next request does too. Set before pre:send, so a
  // handler's own thread_id stands.
  if (getLastAssistantResponseWithContext(state)) {
    submitted.thread_id = THREAD_ID_MAIN;
  }

  let claim: InputDataClaim | undefined;
  const input = selectInputState(state);
  const { pendingStructuredData } = input;
  if (
    useBuiltInData &&
    !(
      pendingStructuredData &&
      order.claimedPendingData === pendingStructuredData
    )
  ) {
    claim = {
      pending: pendingStructuredData,
      manual: input.manualStructuredData,
      uploadIDs: input.pendingUploads.map(({ id }) => id),
    };
    if (pendingStructuredData) {
      order.claimedPendingData = pendingStructuredData;
    }
    const prepared = outgoing.prepareStructuredData(
      pendingStructuredData ? submitted.input.structured_data : undefined,
      pendingStructuredData
    );
    if (prepared.usedPendingData) {
      submitted.input.structured_data = prepared.structuredData;
    }
  }

  // If the options object instructs us to create a silent message, update the history object to respect the silent
  // setting. This means that the message will not show in the UI, but will be sent to the API.
  if (options.silent) {
    submitted.history.silent = true;
  }

  return { submitted, claim };
}

/**
 * Clears the input data a send took, once its `pre:send` handlers accept. Data the input gained while they ran stays
 * for the next message.
 */
function clearClaimedInputData(
  serviceManager: ServiceManager,
  claim: InputDataClaim
) {
  const { store } = serviceManager;
  const isInputToHumanAgent = selectIsInputToHumanAgent(store.getState());
  const input = selectInputState(store.getState());
  const unchanged =
    input.pendingStructuredData === claim.pending &&
    input.manualStructuredData === claim.manual &&
    input.pendingUploads.length === claim.uploadIDs.length &&
    input.pendingUploads.every(
      ({ id }, index) => id === claim.uploadIDs[index]
    );
  if (unchanged) {
    store.dispatch(actions.clearStructuredData(isInputToHumanAgent));
    return;
  }
  if (claim.manual && input.manualStructuredData === claim.manual) {
    store.dispatch(
      actions.updateStructuredData(undefined, isInputToHumanAgent)
    );
  }
  claim.uploadIDs.forEach((id) => {
    store.dispatch(actions.removePendingUpload(id, isInputToHumanAgent));
  });
}

/**
 * Fires `pre:send` on a writable copy of the request. Returns the copy, with the handlers' edits, once they accept.
 * Returns nothing when a handler canceled the send, or a restart or shutdown dropped it while they ran. Rejects with
 * the handler's own error when one fails, and with a `TypeError` when one changed the request's ID.
 *
 * An event message goes out without the gate, as it always has.
 */
async function gatePreSend(
  serviceManager: ServiceManager,
  order: SendOrder,
  submitted: MessageRequest,
  source: MessageSendSource
): Promise<MessageRequest | undefined> {
  const candidate = outgoing.copyRequest(submitted);
  if (candidate.input.message_type === MessageInputType.EVENT) {
    return candidate;
  }
  const { restartCount } = serviceManager;
  const isCurrent = () =>
    restartCount === serviceManager.restartCount && !serviceManager.isShutdown;
  const outcome = await serviceManager.eventBus.gate(
    { type: BusEventType.PRE_SEND, data: candidate, source },
    serviceManager.instance,
    isCurrent
  );
  if (!isCurrent() || outcome.kind === 'canceled') {
    return undefined;
  }
  if (outcome.kind === 'failed') {
    order.reportedGateFailure = { error: outcome.error };
    throw outcome.error;
  }
  if (!candidate.id) {
    candidate.id = submitted.id;
  } else if (candidate.id !== submitted.id) {
    throw new TypeError(
      `send: pre:send handler changed message id from "${submitted.id}" to "${candidate.id}".`
    );
  }
  return candidate;
}

/**
 * Shows and queues a request its `pre:send` handlers accepted, then waits for `customSendMessage`. Resolves when
 * `customSendMessage` completes or the turn is stopped; rejects when `customSendMessage` fails or the send path
 * fails terminally. Retries are handled upstream by `customSendMessage`.
 *
 * The accepted request, with the handlers' edits, is the one truth: the bubble, the stored request, the
 * `customRequestFooterSlot` event, `send` and `customSendMessage` all get it. The bubble draws it with the usual
 * precedence: `input.display_content` when present (unless it is a choice request), then `history.label`, then
 * `input.text`.
 */
async function doSend(
  serviceManager: ServiceManager,
  callerMessage: MessageRequest | string,
  submitted: MessageRequest,
  accepted: MessageRequest,
  source: MessageSendSource,
  options: SendOptions
): Promise<void> {
  const { store } = serviceManager;

  const { localMessage } = outgoing.prepareLocalItem(
    accepted,
    outgoing.originalText(accepted),
    uuid(),
    MessageResponseTypes.TEXT
  );

  // If history.silent is set to true, we don't add the message to the redux store as we do not want to show it.
  // Likewise, in schema/historyToMessages, if the message is coming from the history store, we do not add it to redux
  // either.
  if (!accepted.history.silent) {
    store.dispatch(actions.addLocalMessageItem(localMessage, accepted, true));
  } else {
    store.dispatch(actions.addMessage(accepted));
  }

  // This message is coming from an option/suggestion response type, and we need to let the previous message that
  // displayed the options which item should be marked in state as selected.
  if (options.setValueSelectedForMessageID) {
    store.dispatch(
      actions.messageSetOptionSelected(
        options.setValueSelectedForMessageID,
        accepted
      )
    );
  }

  // The chat freezes only its own copies. It freezes around any typed array they hold, which can't be frozen, and
  // around any value they still share with the caller's object, which stays as the host passed it.
  deepFreezeCopy(accepted, submitted);
  deepFreezeCopy(
    submitted,
    typeof callerMessage === 'object' ? callerMessage : undefined
  );

  // Fire after dispatch so the slot exists when a host reacts. The event wrapper remains writable,
  // while its message is the frozen accepted request, the one the bubble shows.
  //
  // Deliberately not awaited: the send does not depend on the footer's content, and awaiting would let a host
  // handler that throws, never settles, or sends a message of its own take the send down with it.
  serviceManager.messageCoordinator
    .handleCustomRequestFooterSlot(localMessage, accepted)
    .catch((error) => {
      consoleError('A customRequestFooterSlot handler failed.', error);
    });

  await serviceManager.messageCoordinator.enqueueMessage(
    outgoing.copyRequest(accepted),
    source,
    localMessage.ui_state.id,
    options
  );
}

export { coordinateSend };
export type { SendOrder };
