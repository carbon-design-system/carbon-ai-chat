/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKInstanceMessaging } from '../../types/config/ChatSDKInstanceMessaging.js';
import { MessageSendSource } from '../../types/events/eventBusTypes.js';
import type { SendOptions } from '../../types/instance/ChatInstance.js';
import type { ChatInstanceServiceDeskActions } from '../../types/instance/ChatInstanceServiceDeskActions.js';
import type { TypeAndHandler } from '../../types/instance/EventHandlers.js';
import type { HistoryItem } from '../../types/messaging/History.js';
import type { MessageRequest } from '../../types/messaging/Messages.js';
import { selectInputIsReadonly } from '../store/selectors.js';
import { debugLog } from '../utils/miscUtils.js';
import type { ServiceManager } from './ServiceManager.js';

/**
 * Builds the conversation members of a chat's instance: what `createChatSDK`'s
 * handle and the prebuilt chat's `ChatInstance` share. `self` is the object
 * `on`, `off`, and `once` return, so each caller chains on its own object.
 */
function createConversationInstance<Self>(
  serviceManager: ServiceManager,
  self: () => Self
) {
  const { publicStateService } = serviceManager;
  const messaging: ChatSDKInstanceMessaging = {
    send: async (message: MessageRequest | string, options?: SendOptions) => {
      debugLog('Called instance.messaging.send', message, options);
      if (selectInputIsReadonly(serviceManager.store.getState())) {
        throw new Error('You are unable to send messages in read only mode.');
      }
      return serviceManager.actions.send(
        message,
        MessageSendSource.INSTANCE_SEND,
        options
      );
    },

    stop: () => {
      debugLog('Called instance.messaging.stop');
      return serviceManager.messageCoordinator.stop();
    },

    failTurn: (options) => {
      debugLog('Called instance.messaging.failTurn', options);
      return serviceManager.messageCoordinator.failTurn(options);
    },

    addFile: (file) => {
      debugLog('Called instance.messaging.addFile', file);
      return serviceManager.inputActionsService.addFile(file);
    },

    removeFile: (id) => {
      debugLog('Called instance.messaging.removeFile', id);
      serviceManager.inputActionsService.removeFile(id);
    },

    clearError: () => {
      debugLog('Called instance.messaging.clearError');
      serviceManager.messageCoordinator.clearError();
    },

    upsertMessage: async (messageID, state, updater) => {
      debugLog('Called instance.messaging.upsertMessage', messageID, state);
      const { restartCount } = serviceManager;
      try {
        await serviceManager.messageCoordinator.upsertMessage(
          messageID,
          state,
          updater
        );
      } catch (error) {
        if (restartCount === serviceManager.restartCount) {
          serviceManager.messageCoordinator.messageLoadingManager.end();
        }
        throw error;
      }
    },

    removeMessages: async (messageIDs: string[]) => {
      debugLog('Called instance.messaging.removeMessages', messageIDs);
      return serviceManager.actions.removeMessages(messageIDs);
    },

    clearConversation: () => {
      debugLog('Called instance.messaging.clearConversation');
      return serviceManager.actions.restartConversation({
        skipHydration: true,
        endHumanAgentConversation: false,
        fireEvents: false,
      });
    },

    insertHistory: (messages: HistoryItem[]) => {
      debugLog('Called instance.messaging.insertHistory', messages);
      return serviceManager.actions.insertHistory(messages);
    },

    restartConversation: async () => {
      debugLog('Called instance.messaging.restartConversation');
      return serviceManager.actions.restartConversation();
    },
  };
  const serviceDesk: ChatInstanceServiceDeskActions = {
    startConversation: (options) => {
      debugLog('Called instance.serviceDesk.startConversation', options);
      return serviceManager.actions.agentStartConversation(options);
    },

    stopScreenShare: () => {
      debugLog('Called instance.serviceDesk.stopScreenShare');
      return serviceManager.actions.agentStopScreenShare();
    },

    endConversation: () => {
      debugLog('Called instance.serviceDesk.endConversation');
      return serviceManager.actions.agentEndConversation(false);
    },

    updateIsSuspended: async (isSuspended: boolean) => {
      debugLog('Called instance.serviceDesk.updateIsSuspended', isSuspended);
      return serviceManager.actions.agentUpdateIsSuspended(isSuspended);
    },
  };
  return {
    state: {
      get: publicStateService.get,
      subscribe: publicStateService.subscribe,
      select: publicStateService.select,
    },

    on: (handlers: TypeAndHandler | TypeAndHandler[]) => {
      serviceManager.eventBus.on(handlers);
      return self();
    },

    off: (handlers: TypeAndHandler | TypeAndHandler[]) => {
      serviceManager.eventBus.off(handlers);
      return self();
    },

    once: (handlers: TypeAndHandler | TypeAndHandler[]) => {
      serviceManager.eventBus.once(handlers);
      return self();
    },

    messaging,
    serviceDesk,
  };
}

export { createConversationInstance };
