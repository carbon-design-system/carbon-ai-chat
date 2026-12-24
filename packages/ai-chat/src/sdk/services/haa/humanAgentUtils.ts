/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  BusEventType,
  type BusEventHumanAgentPreReceive,
} from '../../../types/events/eventBusTypes';
import type { CleanupBudget } from '../../events/EventBus';
import { outputItemToLocalItem } from '../../schema/outputItemToLocalItem';
import actions from '../../store/actions';
import { markHumanAgentIngress } from '../../store/messageOwnership';
import { LocalMessageItem } from '../../../types/messaging/LocalMessageItem';
import { conditionalSetTimeout } from '../../utils/browserUtils';
import { asyncForEach } from '../../utils/lang/arrayUtils';
import { deepFreezeCopy } from '../../utils/lang/objectUtils';
import { createMessageResponseForItem } from '../../utils/messageUtils';
import { consoleError } from '../../utils/miscUtils';
import { ServiceManager } from '../ServiceManager';
import { getHumanAgentStatusMessageText } from './agentStatusMessage';
import {
  HumanAgentMessageType,
  ResponseUserProfile,
  GenericItem,
  Message,
  MessageResponseTypes,
  TextItem,
  SystemMessageItem,
} from '../../../types/messaging/Messages';
import { LanguagePack } from '../../../types/config/LanguagePack';
import cloneDeep from 'lodash-es/cloneDeep.js';

/**
 * A simple pairing of local messages to the original messages that they belong to.
 */
interface LocalAndOriginalMessagesPair {
  localMessages: LocalMessageItem[];
  originalMessage: Message;
}

/**
 * Creates a LocalAndOriginalMessagesPair.
 */
function toPair(localMessages: LocalMessageItem[], originalMessage: Message) {
  return { localMessages, originalMessage };
}

/** A deep-frozen copy of `value`, for a notice's read-only data. */
function frozenCopy<T>(value: T): T {
  return deepFreezeCopy(cloneDeep(value), value);
}

/**
 * Checks that a pre event's handlers left the message's ID alone. An ID a handler cleared comes back; a changed one
 * throws a `TypeError`.
 */
function keepMessageID(
  message: Message,
  id: string,
  type: BusEventType.HUMAN_AGENT_PRE_SEND | BusEventType.HUMAN_AGENT_PRE_RECEIVE
) {
  if (!message.id) {
    message.id = id;
  } else if (message.id !== id) {
    throw new TypeError(
      `A ${type} handler changed the message id from "${id}" to "${message.id}".`
    );
  }
}

/**
 * Create a local message that represent a status message to display to the user. Returns null
 * when a `human_agent:pre:receive` handler cancels the message or fails. The status change
 * the message reports goes on either way, so a failure is only logged. The caller fires
 * `human_agent:receive` once it adds the message.
 *
 * With a `budget`, the handlers get only the time left in it. When it runs out, the message
 * comes back as the chat wrote it, without the handlers' edits, as a cleanup goes on without
 * a payload its handlers set too late.
 */
async function createHumanAgentLocalMessage(
  agentMessageType: HumanAgentMessageType,
  serviceManager: ServiceManager,
  responseUserProfile?: ResponseUserProfile,
  fireEvents = true,
  budget?: CleanupBudget,
  canShow?: () => boolean
) {
  const text = getHumanAgentStatusMessageText(
    agentMessageType,
    responseUserProfile,
    serviceManager.intl
  );

  const { originalMessage, localMessage } =
    createHumanAgentLocalMessageForType(agentMessageType);

  // Set the text/title based on item type
  if (localMessage.item.response_type === MessageResponseTypes.SYSTEM) {
    (localMessage.item as SystemMessageItem).title = text;
  } else {
    (localMessage.item as TextItem).text = text;
  }

  if (responseUserProfile) {
    originalMessage.message_options = originalMessage.message_options || {};
    originalMessage.message_options.response_user_profile =
      cloneDeep(responseUserProfile);
  }

  if (fireEvents) {
    const { id } = originalMessage;
    if (budget) {
      const unedited = cloneDeep({ originalMessage, localMessage });
      const event: BusEventHumanAgentPreReceive = {
        type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
        data: originalMessage,
      };
      const outcome = await serviceManager.eventBus.gateForCleanup(
        event,
        serviceManager.instance,
        budget
      );
      if (outcome === 'timedOut') {
        return unedited;
      }
      if (outcome === 'failed' || event.cancel) {
        return null;
      }
    } else {
      const outcome = await serviceManager.eventBus.gate(
        { type: BusEventType.HUMAN_AGENT_PRE_RECEIVE, data: originalMessage },
        serviceManager.instance,
        canShow
      );
      if (outcome.kind !== 'accepted') {
        return null;
      }
    }
    try {
      keepMessageID(originalMessage, id, BusEventType.HUMAN_AGENT_PRE_RECEIVE);
    } catch (error) {
      consoleError('The chat did not show the status message.', error);
      return null;
    }
  }

  return { originalMessage, localMessage };
}

/**
 * Creates an empty skeleton of a {@link LocalMessageItem} with the given agent message type.
 */
function createHumanAgentLocalMessageForType(
  agentMessageType: HumanAgentMessageType
) {
  // Define message types that should use SystemMessageItem with 'divider' variant
  const agentVariantTypes = [
    HumanAgentMessageType.HUMAN_AGENT_JOINED,
    HumanAgentMessageType.HUMAN_AGENT_LEFT_CHAT,
    HumanAgentMessageType.HUMAN_AGENT_ENDED_CHAT,
    HumanAgentMessageType.USER_ENDED_CHAT,
    HumanAgentMessageType.CHAT_WAS_ENDED,
    HumanAgentMessageType.RECONNECTED,
  ];

  // Define message types that should use SystemMessageItem with 'default' variant
  const defaultVariantTypes = [
    HumanAgentMessageType.TRANSFER_TO_HUMAN_AGENT,
    HumanAgentMessageType.SHARING_REQUESTED,
    HumanAgentMessageType.SHARING_ACCEPTED,
    HumanAgentMessageType.SHARING_DECLINED,
    HumanAgentMessageType.SHARING_CANCELLED,
    HumanAgentMessageType.SHARING_ENDED,
    HumanAgentMessageType.SYSTEM,
  ];

  // For agent-related message types, create a SystemMessageItem with 'divider' variant
  if (agentVariantTypes.includes(agentMessageType)) {
    const messageItem: SystemMessageItem = {
      response_type: MessageResponseTypes.SYSTEM,
      agent_message_type: agentMessageType,
      variant: 'divider',
      title: '', // Will be set by createHumanAgentLocalMessage
    };
    const originalMessage = createMessageResponseForItem(messageItem);
    const localMessage = outputItemToLocalItem(
      messageItem,
      originalMessage
    ) as LocalMessageItem<SystemMessageItem>;

    return { localMessage, originalMessage };
  }

  // For system/sharing message types, create a SystemMessageItem with 'default' variant
  if (defaultVariantTypes.includes(agentMessageType)) {
    const messageItem: SystemMessageItem = {
      response_type: MessageResponseTypes.SYSTEM,
      agent_message_type: agentMessageType,
      variant: 'default',
      title: '', // Will be set by createHumanAgentLocalMessage
    };
    const originalMessage = createMessageResponseForItem(messageItem);
    const localMessage = outputItemToLocalItem(
      messageItem,
      originalMessage
    ) as LocalMessageItem<SystemMessageItem>;

    return { localMessage, originalMessage };
  }

  // For all other types, create a TextItem
  const messageItem: GenericItem = {
    response_type: MessageResponseTypes.TEXT,
    agent_message_type: agentMessageType,
  };
  const originalMessage = createMessageResponseForItem(messageItem);
  const localMessage = outputItemToLocalItem(
    messageItem,
    originalMessage
  ) as LocalMessageItem<TextItem>;

  return { localMessage, originalMessage };
}

/**
 * Creates a message for the "bot returns" message that is displayed after a chat is ended. If there is no text in
 * the language pack for this message, the message will be undefined.
 */
function createAssistantReturnMessage(languagePack: LanguagePack) {
  // Create a bot message to let the user know the bot has returned.
  const { agent_assistantReturned } = languagePack;

  if (!agent_assistantReturned) {
    // No text, so don't show anything.
    return null;
  }

  const { originalMessage, localMessage } =
    createHumanAgentLocalMessageForType(null);
  (localMessage.item as TextItem).text = agent_assistantReturned;

  return { originalMessage, localMessage };
}

/**
 * Adds the given messages to the redux store and optionally to session history as well.
 */
async function addMessages(
  messagePairs: LocalAndOriginalMessagesPair[],
  showLiveMessages: boolean,
  serviceManager: ServiceManager
) {
  if (showLiveMessages) {
    // Add to the redux store and fire any custom response events that are needed.
    await asyncForEach(
      messagePairs,
      async ({ localMessages, originalMessage }) => {
        // The chat stores the message as it arrived; edits a handler makes to a user_defined event aren't kept.
        const owned = cloneDeep({ localMessages, originalMessage });
        await asyncForEach(localMessages, async (localMessage, index) => {
          await serviceManager.actions.handleUserDefinedResponseItems(
            localMessage,
            originalMessage
          );
          serviceManager.store.dispatch(
            markHumanAgentIngress(
              actions.addLocalMessageItem(
                owned.localMessages[index],
                owned.originalMessage,
                index === 0
              )
            )
          );
        });
      }
    );
  }
}

/**
 * Adds a "bot return" message from the bot after (on an optional delay). This messages will also be sent to the server
 * to be included in the session history.
 *
 * @param botReturnDelay The delay before adding the "bot return" message.
 * @param wasSuspended Indicates if the conversation was suspended before it was ended.
 * @param serviceManager The service manager to use.
 */
async function addAssistantReturnMessage(
  botReturnDelay: number,
  wasSuspended: boolean,
  serviceManager: ServiceManager
) {
  const botReturn = createAssistantReturnMessage(
    serviceManager.store.getState().languagePack
  );
  if (botReturn) {
    const initialRestartCount = serviceManager.restartCount;
    conditionalSetTimeout(() => {
      if (initialRestartCount === serviceManager.restartCount) {
        // Don't show this message if the chat has been restarted since we started waiting.
        addMessages(
          [toPair([botReturn.localMessage], botReturn.originalMessage)],
          !wasSuspended,
          serviceManager
        );
      }
    }, botReturnDelay);
  }
}

/**
 * Adds a status message, such as an "end chat" message, to the message list. This messages will also be sent to the
 * server to be included in the session history.
 *
 * @param agentMessageType The type of the status message.
 * @param responseUserProfile The profile of the agent the message is about (or null if there's none).
 * @param fireEvents Indicates if the agent events should be fired for the status message.
 * @param wasSuspended Indicates if the conversation is or was suspended, which keeps the message out of the list.
 * @param serviceManager The service manager to use.
 * @param budget The time a cleanup has left for its handlers, when the message is part of one.
 * @param canShow Read after the handlers run, when there's no `budget`. False keeps the message out.
 */
async function addHumanAgentStatusMessage(
  agentMessageType: HumanAgentMessageType,
  responseUserProfile: ResponseUserProfile,
  fireEvents: boolean,
  wasSuspended: boolean,
  serviceManager: ServiceManager,
  budget?: CleanupBudget,
  canShow?: () => boolean
) {
  const statusMessage = await createHumanAgentLocalMessage(
    agentMessageType,
    serviceManager,
    responseUserProfile,
    fireEvents,
    budget,
    canShow
  );
  if (!statusMessage) {
    return;
  }
  const { localMessage, originalMessage } = statusMessage;
  await addMessages(
    [toPair([localMessage], originalMessage)],
    !wasSuspended,
    serviceManager
  );
  if (fireEvents) {
    serviceManager.eventBus.notify(
      {
        type: BusEventType.HUMAN_AGENT_RECEIVE,
        data: frozenCopy(originalMessage),
      },
      serviceManager.instance
    );
  }
}

export {
  LocalAndOriginalMessagesPair,
  frozenCopy,
  keepMessageID,
  addMessages,
  toPair,
  addHumanAgentStatusMessage,
  addAssistantReturnMessage,
};
