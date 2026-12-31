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
import { rebuildPendingStructuredData } from '../../store/pendingStructuredData';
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
import type { TrackedUpload } from '../../../types/state/InputState';
import type { ConversationState } from '../../../types/state/ConversationState';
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
   * The input's manual structured data objects that sends took and hold until their message queues or the send ends,
   * so a send made meanwhile leaves them out.
   */
  claimedManualData: Set<StructuredData>;
  /** The input's uploads, by ID, that sends took and hold the same way. */
  claimedUploadIDs: Set<string>;
  /** The last error a `pre:send` gate failed with. The gate logged it, so a caller that logs failures skips it. */
  reportedGateFailure?: { error: unknown };
}

/**
 * What a send took from the input, part by part, and from which input. The send clears these parts once its
 * `pre:send` handlers accept, and records in `removed` what it took out. A send that then fails before its message
 * queues puts that back.
 */
interface InputDataClaim {
  isInputToHumanAgent: boolean;
  manual: StructuredData | undefined;
  uploads: TrackedUpload[];
  removed?: { manual: StructuredData | undefined; uploads: TrackedUpload[] };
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
    source,
    options,
    useBuiltInData
  );
  const { hydrationService } = serviceManager;
  let releaseLaterSends = () => {};
  let sending: Promise<void> | undefined;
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
    // An upload can begin while the handlers run. Reject before any effect.
    assertNoInFlightUpload(store.getState());

    // Cleared before the history load, so the input shows what's left while it runs. A send that rejects after
    // this puts back what it took.
    if (claim) {
      clearClaimedInputData(serviceManager, claim);
    }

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
    if (claim) {
      if (!sending) {
        restoreClaimedInputData(serviceManager, claim);
      }
      releaseClaim(order, claim);
    }
    releaseLaterSends();
  }
  await sending;
}

/**
 * Builds the request the chat would send, on its own copy, with no effect on the chat: defaults, the structured data
 * the input holds, and the silent flag. Claims what it took from the input and returns that claim, so the send clears
 * only that. Manual data and uploads another send holds are left for that send. Throws, before claiming anything,
 * when it would take more files than `upload.maxFiles`, except for the welcome request, which the chat sends itself
 * and the user can't hold back. That request then takes none of the files, so they stay in the input.
 */
function prepareRequest(
  serviceManager: ServiceManager,
  order: SendOrder,
  message: MessageRequest | string,
  source: MessageSendSource,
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
  if (useBuiltInData) {
    const isInputToHumanAgent = selectIsInputToHumanAgent(state);
    const input = selectInputState(state);
    const manual =
      input.manualStructuredData &&
      !order.claimedManualData.has(input.manualStructuredData)
        ? input.manualStructuredData
        : undefined;
    const unclaimed = input.pendingUploads.filter(
      ({ id }) => !order.claimedUploadIDs.has(id)
    );
    // A failed send gives its files back ahead of any added meanwhile, which can leave more than the limit.
    const maxFiles = state.config.public.upload?.maxFiles;
    const overLimit = maxFiles !== undefined && unclaimed.length > maxFiles;
    // The chat sends the welcome request itself, so it goes out, but leaves files past the limit in the input for
    // the user to trim.
    const uploads =
      overLimit && source === MessageSendSource.WELCOME_REQUEST
        ? []
        : unclaimed;
    if (overLimit && source !== MessageSendSource.WELCOME_REQUEST) {
      throw new Error(
        `The input holds ${unclaimed.length} files but upload.maxFiles is ${maxFiles}, which can happen after a failed send gives its files back, so the message wasn't sent. Remove files with messaging.removeFile, using the IDs in state.get().pendingUploads, then send again.`
      );
    }
    const taken = rebuildPendingStructuredData({
      manualStructuredData: manual,
      pendingUploads: uploads,
    });
    const prepared = outgoing.prepareStructuredData(
      taken ? submitted.input.structured_data : undefined,
      taken
    );
    if (prepared.usedPendingData) {
      submitted.input.structured_data = prepared.structuredData;
    }
    claim = { isInputToHumanAgent, manual, uploads };
    if (manual) {
      order.claimedManualData.add(manual);
    }
    uploads.forEach(({ id }) => order.claimedUploadIDs.add(id));
  }

  // If the options object instructs us to create a silent message, update the history object to respect the silent
  // setting. This means that the message will not show in the UI, but will be sent to the API.
  if (options.silent) {
    submitted.history.silent = true;
  }

  return { submitted, claim };
}

/**
 * Clears the input data a send took, once its `pre:send` handlers accept, and records what it removed. Data the
 * input gained while they ran stays for the next message.
 */
function clearClaimedInputData(
  serviceManager: ServiceManager,
  claim: InputDataClaim
) {
  const { store } = serviceManager;
  const { isInputToHumanAgent } = claim;
  const input = getInputSlice(store.getState(), isInputToHumanAgent);
  const claimedIDs = new Set(claim.uploads.map(({ id }) => id));
  const removed = {
    manual:
      claim.manual && input.manualStructuredData === claim.manual
        ? claim.manual
        : undefined,
    uploads: input.pendingUploads.filter(({ id }) => claimedIDs.has(id)),
  };
  claim.removed = removed;
  const unchanged =
    input.manualStructuredData === removed.manual &&
    input.pendingUploads.length === removed.uploads.length;
  if (unchanged) {
    store.dispatch(actions.clearStructuredData(isInputToHumanAgent));
    return;
  }
  if (removed.manual) {
    store.dispatch(
      actions.updateStructuredData(undefined, isInputToHumanAgent)
    );
  }
  removed.uploads.forEach(({ id }) => {
    store.dispatch(actions.removePendingUpload(id, isInputToHumanAgent));
  });
}

/**
 * Puts back what a send cleared, when it fails before its message queues, into the input it came from. Manual data
 * comes back only if the input has none, so data the host set meanwhile wins. Uploads come back ahead of any added
 * meanwhile, in the order they had, unless the input already holds their IDs.
 */
function restoreClaimedInputData(
  serviceManager: ServiceManager,
  { isInputToHumanAgent, removed }: InputDataClaim
) {
  if (!removed) {
    return;
  }
  const { store } = serviceManager;
  const input = getInputSlice(store.getState(), isInputToHumanAgent);
  if (removed.manual && !input.manualStructuredData) {
    store.dispatch(
      actions.updateStructuredData(removed.manual, isInputToHumanAgent)
    );
  }
  const present = new Set(input.pendingUploads.map(({ id }) => id));
  const restored = removed.uploads.filter(({ id }) => !present.has(id));
  if (!restored.length) {
    return;
  }
  // The add action appends, so the uploads added meanwhile come off and go back on after the restored ones.
  const addedMeanwhile = input.pendingUploads;
  addedMeanwhile.forEach(({ id }) => {
    store.dispatch(actions.removePendingUpload(id, isInputToHumanAgent));
  });
  [...restored, ...addedMeanwhile].forEach((upload) => {
    store.dispatch(actions.addPendingUpload(upload, isInputToHumanAgent));
  });
}

/** The input slice a claim came from: the agent's or the assistant's. */
function getInputSlice(state: ConversationState, isInputToHumanAgent: boolean) {
  return isInputToHumanAgent
    ? state.humanAgentState.inputState
    : state.assistantInputState;
}

/** Gives up a send's hold on what it took, so a later send can take whatever of it the input still has. */
function releaseClaim(order: SendOrder, claim: InputDataClaim) {
  if (claim.manual) {
    order.claimedManualData.delete(claim.manual);
  }
  claim.uploads.forEach(({ id }) => order.claimedUploadIDs.delete(id));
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
