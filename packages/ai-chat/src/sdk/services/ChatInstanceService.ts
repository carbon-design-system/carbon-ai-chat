/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  ServiceManager,
  type UserDefinedElementRegistryItem,
} from './ServiceManager';
import type { StartConversationOptions } from './haa/HumanAgentService';
import { VIEW_STATE_ALL_CLOSED } from '../store/reducerUtils';
import { hasServiceDesk } from '../utils/messageUtils';
import { agentUpdateIsSuspended } from '../store/humanAgentActions';
import { AppStateMessages } from '../../types/state/ChatMessagesState';
import { ViewState, ViewType } from '../../types/instance/apiTypes';

import { LocalMessageItem } from '../../types/messaging/LocalMessageItem';

import { HistoryItem } from '../../types/messaging/History';

import { callOnError, consoleError } from '../utils/miscUtils';
import {
  GenericItem,
  Message,
  MessageRequest,
  MessageResponse,
  PartialOrCompleteItemChunk,
  ResponseUserProfile,
  StreamChunk,
  StructuredData,
} from '../../types/messaging/Messages';
import {
  AddMessageOptions,
  MessageState,
} from '../../types/config/MessagingConfig';
import {
  MainWindowCloseReason,
  MainWindowOpenReason,
  MessageSendSource,
  ViewChangeReason,
} from '../../types/events/eventBusTypes';
import { SendOptions } from '../../types/instance/ChatInstance';
import { PublicChatState } from '../../types/instance/PublicChatState';
import { OnErrorData } from '../../types/config/ErrorConfig';
import { DeepPartial } from '../../types/utilities/DeepPartial';
import type { JSONContent } from '@tiptap/core';

/**
 * This class is responsible for handling various "actions" that the system can perform including actions that can
 * be initiated by custom code running in the host page and is an implementation of the public interface to the widget.
 */
class ChatInstanceService {
  /**
   * The service manager to use to access services.
   */
  private serviceManager: ServiceManager;

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /**
   * @see HydrationService.hydrateChat. A failure was already reported through
   * `onError`; only `createChatSDK` acts on it, so this resolves without it.
   */
  async hydrateChat(
    alternateWelcomeRequest?: MessageRequest,
    alternateOptions?: SendOptions
  ): Promise<void> {
    await this.serviceManager.hydrationService.hydrateChat(
      alternateWelcomeRequest,
      alternateOptions
    );
  }

  /** @see PublicStateService.getPublicChatState */
  getPublicChatState(): PublicChatState {
    return this.serviceManager.publicStateService.getPublicChatState();
  }

  updateRawInputValue(updater: (previous: string) => string) {
    return this.serviceManager.inputActionsService.updateRawInputValue(updater);
  }

  async updateInputContent(
    updater: (previous: JSONContent) => JSONContent
  ): Promise<void> {
    return this.serviceManager.inputActionsService.updateInputContent(updater);
  }

  ensureInputEditor() {
    return this.serviceManager.inputActionsService.ensureInputEditor();
  }

  updateStructuredData(
    updater: (
      previous: StructuredData | undefined
    ) => StructuredData | undefined
  ) {
    return this.serviceManager.inputActionsService.updateStructuredData(
      updater
    );
  }

  removePendingUpload(uploadId: string) {
    return this.serviceManager.inputActionsService.removePendingUpload(
      uploadId
    );
  }

  async handleFileSelectedForUpload(file: File): Promise<void> {
    return this.serviceManager.inputActionsService.handleFileSelectedForUpload(
      file
    );
  }

  /**
   * Calls the send function but catches any errors and logs them to avoid us having any uncaught exceptions thrown
   * to the browser.
   */
  async sendWithCatch(
    message: MessageRequest | string,
    source: MessageSendSource,
    options: SendOptions = {},
    ignoreHydration = false
  ) {
    try {
      await this.send(message, source, options, ignoreHydration);
    } catch (error) {
      consoleError('An error occurred sending the message', error);
    }
  }

  /** @see MessageCoordinator.send */
  async send(
    message: MessageRequest | string,
    source: MessageSendSource,
    options: SendOptions = {},
    ignoreHydration = false
  ) {
    return this.serviceManager.messageCoordinator.send(
      message,
      source,
      options,
      ignoreHydration
    );
  }

  /** @see MessageCoordinator.receive */
  async receive(
    message: MessageResponse,
    isLatestWelcomeNode = false,
    requestMessage?: MessageRequest,
    origin: 'addMessage' | 'chunk' = 'addMessage'
  ) {
    return this.serviceManager.messageCoordinator.receive(
      message,
      isLatestWelcomeNode,
      requestMessage,
      origin
    );
  }

  /** @see MessageCoordinator.removeMessages */
  async removeMessages(messageIDs: string[]) {
    return this.serviceManager.messageCoordinator.removeMessages(messageIDs);
  }

  /** @see MessageCoordinator.insertHistory */
  async insertHistory(messages: HistoryItem[]) {
    return this.serviceManager.messageCoordinator.insertHistory(messages);
  }

  /**
   * Receives a chunk from a stream.
   */
  async receiveChunk(
    chunk: StreamChunk,
    messageID?: string,
    options: AddMessageOptions = {}
  ) {
    return this.serviceManager.messageCoordinator.receiveChunk(
      chunk,
      messageID,
      options
    );
  }

  announceStreamStarts(
    messageID: string,
    content: {
      hasReasoning: boolean;
      hasDisplayableContent: boolean;
      responseUserProfile?: DeepPartial<ResponseUserProfile>;
    }
  ) {
    return this.serviceManager.streamAnnouncerService.announceStreamStarts(
      messageID,
      content
    );
  }

  /** @see SlotEventService.getOrCreateUserDefinedElement */
  getOrCreateUserDefinedElement(
    messageItemID: string
  ): UserDefinedElementRegistryItem {
    return this.serviceManager.slotEventService.getOrCreateUserDefinedElement(
      messageItemID
    );
  }

  /** @see SlotEventService.handleUserDefinedResponseItems */
  async handleUserDefinedResponseItems(
    localMessage: LocalMessageItem,
    originalMessage: Message,
    messageState?: MessageState,
    localItemsByID?: Record<string, LocalMessageItem>,
    isCurrent?: () => boolean
  ) {
    return this.serviceManager.messageCoordinator.handleUserDefinedResponseItems(
      localMessage,
      originalMessage,
      messageState,
      localItemsByID,
      isCurrent
    );
  }

  /** @see SlotEventService.handleUserDefinedResponseItemsChunk */
  async handleUserDefinedResponseItemsChunk(
    messageID: string,
    chunk: PartialOrCompleteItemChunk,
    messageItem: DeepPartial<GenericItem>
  ) {
    return this.serviceManager.slotEventService.handleUserDefinedResponseItemsChunk(
      messageID,
      chunk,
      messageItem
    );
  }

  /** @see SlotEventService.handleCustomFooterSlot */
  async handleCustomFooterSlot(
    localMessage: LocalMessageItem,
    originalMessage: MessageResponse,
    isCurrent?: () => boolean
  ) {
    return this.serviceManager.slotEventService.handleCustomFooterSlot(
      localMessage,
      originalMessage,
      isCurrent
    );
  }

  /** @see SlotEventService.handleCustomRequestFooterSlot */
  async handleCustomRequestFooterSlot(
    localMessage: LocalMessageItem,
    originalMessage: MessageRequest
  ) {
    return this.serviceManager.slotEventService.handleCustomRequestFooterSlot(
      localMessage,
      originalMessage
    );
  }

  // updateLanguagePack removed; use top-level `strings` prop on components.

  /**
   * Changes the view through the attached view. With no view attached it does
   * nothing and resolves with every part closed, since nothing is drawn.
   */
  async changeView(
    newView: ViewType | Partial<ViewState>,
    reason: {
      viewChangeReason: ViewChangeReason;
      mainWindowOpenReason?: MainWindowOpenReason;
      mainWindowCloseReason?: MainWindowCloseReason;
    },
    tryHydrating = true,
    forceViewChange = false
  ): Promise<ViewState> {
    const view = this.serviceManager.view.current;
    if (!view) {
      return { ...VIEW_STATE_ALL_CLOSED };
    }
    return view.instance.changeView(
      newView,
      reason,
      tryHydrating,
      forceViewChange
    );
  }

  /**
   * Fires an error event to notify listeners that an error occurred.
   *
   * @param error Details about the error or the error object.
   */
  errorOccurred(error: OnErrorData) {
    consoleError('An error has occurred', error);

    if (error.catastrophicErrorType) {
      this.serviceManager.view.current?.instance.showCatastrophicError?.();
    }
    callOnError(
      this.serviceManager.store.getState().config.public.onError,
      error
    );
  }

  conversationErrorOccurred(error: OnErrorData, generation?: number) {
    const failure = this.serviceManager.messageCoordinator.fail(
      error,
      generation
    );
    if (failure) {
      this.errorOccurred(error);
    }
    return failure;
  }

  /** @see HydrationService.restartConversation */
  async restartConversation(options: RestartConversationOptions = {}) {
    return this.serviceManager.hydrationService.restartConversation(options);
  }

  /** @see HydrationService.destroySession */
  async destroySession(keepOpenState: boolean) {
    return this.serviceManager.hydrationService.destroySession(keepOpenState);
  }

  /**
   * Ends the conversation with a human agent. This does not request confirmation from the user first. If the user
   * is not connected or connecting to a human agent, this function has no effect. You can determine if the user is
   * connected or connecting by calling {@link ChatInstance.getState}. Note that this function
   * returns a Promise that only resolves when the conversation has ended. This includes after the
   * {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT} and {@link BusEventType.HUMAN_AGENT_END_CHAT} events have been fired and
   * resolved.
   */
  agentEndConversation(endedByUser: boolean) {
    return this.serviceManager.humanAgentService.endChat(endedByUser);
  }

  /**
   * `messaging.loadHistory()`. Starts the load or joins the one running, with
   * `agentStartConversation`'s rules: it rejects on a removed chat, on a restart
   * during the load, and on a failed load only when the chat hadn't loaded
   * before the call.
   */
  async loadHistoryOnRequest() {
    const { serviceManager } = this;
    const removed = () =>
      new Error('The chat was removed, so loadHistory loaded nothing.');
    if (serviceManager.isShutdown) {
      throw removed();
    }
    const { restartCount } = serviceManager;
    const wasLoaded = serviceManager.store.getState().isHydrated;
    const failure = await serviceManager.hydrationService.hydrateChat();
    if (serviceManager.isShutdown) {
      throw removed();
    }
    if (restartCount !== serviceManager.restartCount) {
      throw new Error(
        'The conversation restarted while history loaded, so loadHistory finished nothing.'
      );
    }
    // A load that failed before this call is the host's to retry by restarting.
    if (failure && !wasLoaded) {
      throw failure.error;
    }
  }

  /**
   * `serviceDesk.startConversation()`. The desk is created while the chat
   * loads, so a chat that hasn't loaded loads first, with no welcome turn for
   * the start to wait on. The service is looked up after the load, since a
   * factory change can replace it.
   */
  async agentStartConversation(options?: StartConversationOptions) {
    const { serviceManager } = this;
    const removed = () =>
      new Error('The chat was removed, so startConversation started nothing.');
    if (serviceManager.isShutdown) {
      throw removed();
    }
    if (!hasServiceDesk(serviceManager.store.getState().config)) {
      throw new Error(
        "There's no serviceDeskFactory in the config, so startConversation started nothing."
      );
    }
    const { restartCount } = serviceManager;
    const wasLoaded = serviceManager.store.getState().isHydrated;
    const failure = await serviceManager.hydrationService.hydrateChat(
      undefined,
      undefined,
      true
    );
    if (serviceManager.isShutdown) {
      throw removed();
    }
    if (restartCount !== serviceManager.restartCount) {
      throw new Error(
        'The conversation restarted while the chat loaded, so startConversation started nothing.'
      );
    }
    // A load that failed before this call is the host's to retry by restarting.
    if (failure && !wasLoaded) {
      throw failure.error;
    }
    await serviceManager.humanAgentService.startConversation(options);
    // Removal can land while the pre-start handlers run.
    if (serviceManager.isShutdown) {
      throw removed();
    }
  }

  /**
   * `serviceDesk.stopScreenShare()`: what the "stop sharing" button does, and
   * nothing when no share is running, including on a removed chat.
   */
  async agentStopScreenShare() {
    const { serviceManager } = this;
    if (
      serviceManager.isShutdown ||
      !serviceManager.store.getState().humanAgentState.isScreenSharing
    ) {
      return;
    }
    await serviceManager.humanAgentService.screenShareStop();
  }

  /**
   * Sets the suspended state for an agent conversation. A conversation can be suspended or un-suspended only if the
   * user is currently connecting or connected to an agent. If a conversation is suspended, then messages from the user
   * will no longer be routed to the service desk and incoming messages from the service desk will not be displayed. In
   * addition, the current connection status with an agent will not be shown.
   */
  agentUpdateIsSuspended(isSuspended: boolean) {
    this.serviceManager.store.dispatch(agentUpdateIsSuspended(isSuspended));
  }

  /** @see SlotEventService.createElementsForUserDefinedResponses */
  async createElementsForUserDefinedResponses(messages: AppStateMessages) {
    return this.serviceManager.slotEventService.createElementsForUserDefinedResponses(
      messages
    );
  }

  /** @see SlotEventService.replayFooterSlots */
  async replayFooterSlots(messages: AppStateMessages) {
    return this.serviceManager.slotEventService.replayFooterSlots(messages);
  }
}

/**
 * Options for restarting a conversation — re-exported from HydrationService for call-site compatibility.
 */
interface RestartConversationOptions {
  /**
   * Indicates if restarting the conversation should skip the hydration of a new conversation.
   */
  skipHydration?: boolean;

  /**
   * Indicates if a conversation with a human agent should be ended. This defaults to true.
   */
  endHumanAgentConversation?: boolean;

  /**
   * Indicates if the "pre:restartConversation" and "restartConversation" events should be fired. This defaults to true.
   */
  fireEvents?: boolean;
}

export { ChatInstanceService };
