/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import actions from '../../sdk/store/actions.js';
import {
  selectInputState,
  selectIsInputToHumanAgent,
} from '../../sdk/store/selectors.js';
import { createMessageRequestForText } from '../../sdk/utils/messageUtils.js';
import { shouldSendSilently } from '../utils/fileAttachments.js';
import {
  BusEventType,
  MainWindowCloseReason,
  MessageSendSource,
  ViewChangeReason,
} from '../../types/events/eventBusTypes.js';
import { ViewType } from '../../types/instance/apiTypes.js';
import type { ServiceManager } from '../../sdk/services/ServiceManager.js';
import type { SendOptions } from '../../types/instance/ChatInstance.js';
import type { JSONContent } from '@tiptap/core';
import { requestStopFromInput } from './assistantInputCommands.js';
import { fireUserEvent } from './fireUserEvent.js';
import { viewActions } from '../state/index.js';
import { chatStore } from './attachChatView.js';

export class InputCallbacks {
  private scrollTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    private serviceManager: ServiceManager,
    private scrollMessages: () => void
  ) {}

  disconnect = () => {
    this.scrollTimers.forEach(clearTimeout);
    this.scrollTimers.clear();
  };

  onStopStreaming = (markPending: () => void): Promise<void> =>
    requestStopFromInput(this.serviceManager, markPending);

  onSendInput = async (
    text: string,
    source: MessageSendSource,
    options?: SendOptions,
    displayContent?: JSONContent
  ) => {
    const currentState = this.serviceManager.store.getState();
    const isInputToHumanAgent = selectIsInputToHumanAgent(currentState);
    const { files, pendingStructuredData } = selectInputState(currentState);
    if (isInputToHumanAgent) {
      this.serviceManager.humanAgentService.sendMessageToAgent(
        text,
        files,
        displayContent
      );
    } else {
      const messageRequest = createMessageRequestForText(text, displayContent);
      this.serviceManager.actions.sendWithCatch(messageRequest, source, {
        ...options,
        silent:
          options?.silent ?? shouldSendSilently(text, pendingStructuredData),
      });
    }
    if (files.length) {
      this.serviceManager.store.dispatch(
        actions.clearInputFiles(isInputToHumanAgent)
      );
    }
  };

  onRestart = async () => {
    await this.serviceManager.actions.restartConversation();
  };

  onClose = async () => {
    await this.serviceManager.actions.changeView(ViewType.LAUNCHER, {
      viewChangeReason: 'main_window_minimized' as ViewChangeReason,
      mainWindowCloseReason: MainWindowCloseReason.DEFAULT_MINIMIZE,
    });
  };

  onToggleHomeScreen = () => {
    const willShowMessages = chatStore(this.serviceManager).getState().view
      .persistedToBrowserStorage.homeScreenState.isHomeScreenOpen;
    this.serviceManager.store.dispatch(viewActions.toggleHomeScreen());
    if (willShowMessages) {
      const timer = setTimeout(() => {
        this.scrollTimers.delete(timer);
        this.scrollMessages();
      }, 0);
      this.scrollTimers.add(timer);
    }
  };

  onAcceptDisclaimer = () => {
    this.serviceManager.store.dispatch(viewActions.acceptDisclaimer());
    fireUserEvent(this.serviceManager, {
      type: BusEventType.DISCLAIMER_ACCEPTED,
    });
  };
}

export function requestInputFocus(
  agentDisplayState: {
    isConnectingOrConnected: boolean;
    disableInput: boolean;
  },
  focusHumanAgentBanner: () => boolean | void,
  focusComposer: () => boolean
) {
  try {
    if (
      agentDisplayState.isConnectingOrConnected &&
      agentDisplayState.disableInput &&
      focusHumanAgentBanner()
    ) {
      return;
    }
    focusComposer();
  } catch (error) {
    console.error('An error occurred in requestInputFocus', error);
  }
}

export function shouldDisableInput(
  isReadonly: boolean,
  isDisabled: boolean,
  agentDisablesInput: boolean
) {
  return isReadonly || isDisabled || agentDisablesInput;
}

export function shouldDisableSend(inputDisabled: boolean, isHydrated: boolean) {
  return inputDisabled || !isHydrated;
}

export function isUploadButtonDisabled(
  numFiles: number,
  uploadInProgress: boolean,
  allowMultipleFileUploads: boolean
) {
  return (numFiles > 0 || uploadInProgress) && !allowMultipleFileUploads;
}
