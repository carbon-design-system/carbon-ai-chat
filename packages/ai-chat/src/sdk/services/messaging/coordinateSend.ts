/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import { OutgoingMessageService } from './outbound/OutgoingMessageService';
import actions from '../../store/actions';
import {
  selectInputState,
  selectIsInputToHumanAgent,
} from '../../store/selectors';
import { addDefaultsToMessage, THREAD_ID_MAIN } from '../../utils/messageUtils';
import { consoleError } from '../../utils/miscUtils';
import { deepFreeze, deepFreezeCopy } from '../../utils/lang/objectUtils';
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

const outgoing = new OutgoingMessageService();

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

  const { submitted, mergedPendingData } = prepareRequest(
    serviceManager,
    message,
    options,
    useBuiltInData
  );
  const accepted = await gatePreSend(serviceManager, submitted, source);
  if (!accepted) {
    return;
  }

  presentation?.announceSending();
  presentation?.requestComposerFocus();

  // Clear any currently active response while awaiting the next one (even before hydration).
  store.dispatch(actions.setActiveResponseId(null));

  presentation?.closeHomeScreenIfOpen();
  presentation?.closeResponsePanelIfOpen();

  // Data that arrived while the gate ran wasn't merged, so it stays for the next message.
  if (
    useBuiltInData &&
    selectInputState(store.getState()).pendingStructuredData ===
      mergedPendingData
  ) {
    store.dispatch(
      actions.clearStructuredData(selectIsInputToHumanAgent(store.getState()))
    );
  }

  const { hydrationService } = serviceManager;
  let releaseLaterSends = () => {};
  let sending: Promise<void>;
  try {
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
    releaseLaterSends();
  }
  await sending;
}

/**
 * Builds the request the chat would send, on its own copy, with no effect on the chat: defaults, the pending
 * structured data the input holds, and the silent flag. Returns the pending data it merged, so the send clears
 * only that.
 */
function prepareRequest(
  serviceManager: ServiceManager,
  message: MessageRequest | string,
  options: SendOptions,
  useBuiltInData: boolean
) {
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

  let mergedPendingData: StructuredData | undefined;
  if (useBuiltInData) {
    const { pendingStructuredData } = selectInputState(
      serviceManager.store.getState()
    );
    mergedPendingData = pendingStructuredData;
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

  return { submitted, mergedPendingData };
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
 * The bubble shows the text as it was submitted; the stored request and the one that goes out carry the handlers'
 * edits.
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
    outgoing.originalText(submitted),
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

  // The chat's own copies freeze around any typed array they hold, which can't be frozen.
  deepFreezeCopy(accepted, submitted);
  deepFreezeCopy(
    submitted,
    typeof callerMessage === 'object' ? callerMessage : undefined
  );
  // Preserve the caller's existing freeze. The chat sends its own copy.
  if (typeof callerMessage === 'object') {
    deepFreeze(callerMessage);
  }

  // Fire after dispatch so the slot exists when a host reacts. The event wrapper remains writable,
  // while its message is the frozen request as it was submitted, which is what the bubble shows.
  //
  // Deliberately not awaited: the send does not depend on the footer's content, and awaiting would let a host
  // handler that throws, never settles, or sends a message of its own take the send down with it.
  serviceManager.messageCoordinator
    .handleCustomRequestFooterSlot(localMessage, submitted)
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
