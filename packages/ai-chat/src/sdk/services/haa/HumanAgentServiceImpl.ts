/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import merge from 'lodash-es/merge.js';
import { DeepPartial } from '../../../types/utilities/DeepPartial';

import inputItemToLocalItem from '../../schema/inputItemToLocalItem';
import {
  createLocalMessageForInlineError,
  outputItemToLocalItem,
} from '../../schema/outputItemToLocalItem';
import actions from '../../store/actions';
import {
  agentUpdateIsTyping,
  endChat,
  setAgentAvailability,
  setHumanAgentJoined,
  setHumanAgentLeftChat,
  setIsConnecting,
  setIsReconnecting,
  setIsScreenSharing,
  setPersistedServiceDeskState,
  setShowScreenShareRequest,
  updateCapabilities,
  updateFilesUploadInProgress,
} from '../../store/humanAgentActions';
import { FileUpload } from '../../../types/config/ServiceDeskConfig';
import {
  LocalMessageItem,
  MessageErrorState,
} from '../../../types/messaging/LocalMessageItem';
import { FileStatusValue } from '../../utils/constants';
import { deepFreeze } from '../../utils/lang/objectUtils';
import { resolveOrTimeout } from '../../utils/lang/promiseUtils';
import {
  createOpenCleanupBudget,
  startCleanupBudget,
  type CleanupBudget,
  type OpenCleanupBudget,
} from '../../events/EventBus';
import {
  addDefaultsToMessage,
  createMessageRequestForFileUpload,
  createMessageRequestForText,
  createMessageResponseForItem,
  createMessageResponseForText,
  hasServiceDesk,
  isConnectToHumanAgent,
  isResponse,
} from '../../utils/messageUtils';
import { assertType, consoleError, debugLog } from '../../utils/miscUtils';
import {
  ResolvablePromise,
  resolvablePromise,
} from '../../utils/resolvablePromise';
import { ServiceManager } from '../ServiceManager';
import {
  HumanAgentsOnlineStatus,
  CreateHumanAgentServiceFunction,
  HumanAgentService,
  StartConversationOptions,
} from './HumanAgentService';
import {
  addHumanAgentStatusMessage,
  addAssistantReturnMessage,
  addMessages,
  frozenCopy,
  keepMessageID,
  LocalAndOriginalMessagesPair,
  toPair,
} from './humanAgentUtils';
import {
  HumanAgentMessageType,
  ResponseUserProfile,
  ConnectToHumanAgentItem,
  Message,
  MessageResponse,
  MessageResponseTypes,
  TextItem,
} from '../../../types/messaging/Messages';
import type { ConversationAppConfig } from '../../../types/state/ConversationState';
import type { ChatSDKServiceDeskConfig } from '../../../types/config/ChatSDKServiceDeskConfig';
import { OnErrorType } from '../../../types/config/ErrorConfig';
import {
  AdditionalDataToAgent,
  AgentAvailability,
  ErrorType,
  ScreenShareState,
  ServiceDesk,
  ServiceDeskCallback,
  ServiceDeskCapabilities,
  ServiceDeskErrorInfo,
  ServiceDeskFactoryParameters,
} from '../../../types/config/ServiceDeskConfig';
import {
  BusEventHumanAgentPreEndChat,
  BusEventHumanAgentPreReceive,
  BusEventHumanAgentPreStartChat,
  BusEventType,
} from '../../../types/events/eventBusTypes';
import { JSONContent } from '@tiptap/core';

/**
 * The amount of time to wait when a message is sent to the service desk before displaying a warning if the service
 * desk doesn't indicate the message was received.
 */
const SEND_TIMEOUT_WARNING_MS = 3000;

/**
 * The amount of time to wait when a message is sent to the service desk before displaying an error if the service
 * desk doesn't indicate the message was received.
 */
const SEND_TIMEOUT_ERROR_MS = 20000;

/**
 * The amount of time to wait before an attempt to end a chat times out, and we close it anyway.
 */
const END_CHAT_TIMEOUT_MS = 5000;

function ignoreError() {
  // The caller of the end that failed hears of it.
}

/**
 * The amount of time to wait before a check for agent availability times out if there's no answer.
 */
const AVAILABILITY_TIMEOUT_MS = 5000;

/**
 * The amount of time to wait before displaying the "bot returns" message.
 */
const BOT_RETURN_DELAY = 1500;

const {
  FROM_USER,
  RECONNECTED,
  DISCONNECTED,
  HUMAN_AGENT_ENDED_CHAT,
  HUMAN_AGENT_JOINED,
  USER_ENDED_CHAT,
  CHAT_WAS_ENDED,
  TRANSFER_TO_HUMAN_AGENT,
  HUMAN_AGENT_LEFT_CHAT,
  RELOAD_WARNING,
  SHARING_CANCELLED,
  SHARING_DECLINED,
  SHARING_ACCEPTED,
  SHARING_REQUESTED,
  SHARING_ENDED,
} = HumanAgentMessageType;

/**
 * Stands in for the service desk once the chat shuts down, so no later call
 * reaches the real one. It has no `reconnect`, so nothing reconnects either.
 */
const DISCONNECTED_DESK: ServiceDesk = Object.freeze({
  startChat: async () => {},
  endChat: async () => {},
  sendMessageToAgent: async () => {},
});

class HumanAgentServiceImpl implements HumanAgentService {
  /**
   * The service manager to use to access services.
   */
  private serviceManager: ServiceManager;

  /**
   * The instance of the service desk wrapper used to communicate with the actual service desk.
   */
  private serviceDesk: ServiceDesk;

  /**
   * This is the callback handed to the service desk that it will use to send information back to us.
   */
  private serviceDeskCallback: ServiceDeskCallbackImpl<any>;

  /**
   * Indicates if the human agent service has been initialized. This does not mean a chat has started, just that the service is ready.
   */
  hasInitialized = false;

  /** The factory this service's desk came from; see {@link HumanAgentService}. */
  serviceDeskFactory: unknown;

  /**
   * Indicates if a chat has started (the startChat function has been called). It does not necessarily mean that an
   * agent has joined and a full chat is in progress.
   */
  chatStarted = false;

  /**
   * True while {@link startChat} awaits its checks, before it sets {@link chatStarted}, and while a
   * start a `pre:startChat` handler failed backs out. A second start in either window would pass the
   * `chatStarted` guard.
   */
  private isPreparingStart = false;

  /**
   * Indicates if the service desk has gotten into a disconnected error state.
   */
  showingDisconnectedError = false;

  /**
   * Indicates if an agent is currently typing.
   */
  isHumanAgentTyping = false;

  /**
   * The timer that is waiting for an agent to join. When this timer fires, the chat will be ended and an error will
   * be displayed.
   */
  waitingForHumanAgentJoinedTimer: ReturnType<typeof setTimeout>;

  /** The send warning and failure timers still waiting, so shutdown can stop them. */
  private sendTimers = new Set<ReturnType<typeof setTimeout>>();

  /**
   * The current set of files that are being uploaded.
   */
  uploadingFiles = new Set<string>();

  /**
   * If we are displaying a screen sharing request to the user, this Promise is used to resolve the user's response.
   */
  screenShareRequestPromise: ResolvablePromise<ScreenShareState>;

  /**
   * Aborts the signal the host's `onScreenShareRequest` got, when the request
   * it's answering ends before it answers.
   */
  private screenShareAbortController: AbortController | null = null;

  /**
   * We only want to show the refresh/leave warning when the first agent joins, so we use this boolean to track if the
   * warning has been shown.
   */
  showLeaveWarning = true;

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /** Changes the attached view's message loading counter, if one is attached. */
  private changeViewLoadingCounter(amount: number) {
    this.serviceManager.view?.current?.humanAgent.changeMessageLoadingCounter?.(
      amount
    );
  }

  /**
   * If a custom service desk is configured, returns the name.
   */
  public getCustomServiceDeskName() {
    return this.serviceManager.store.getState().config.public.serviceDeskFactory
      ? this.serviceDesk.getName?.()
      : undefined;
  }

  /**
   * Initializes this service. This will create the service desk instance that can be used for communicating with
   * service desks.
   */
  public async initialize() {
    if (this.serviceDesk) {
      throw new Error('A service desk has already been created!');
    }

    this.hasInitialized = true;

    // A chat that shut down creates no desk.
    if (this.serviceManager.isShutdown) {
      this.serviceDesk = DISCONNECTED_DESK;
      return;
    }

    const { store, instance } = this.serviceManager;
    const state = store.getState();
    const { config, persistedToBrowserStorage } = state;
    const serviceDeskState = cloneDeep(
      persistedToBrowserStorage.humanAgentState.serviceDeskState
    );

    this.serviceDeskCallback = new ServiceDeskCallbackImpl(
      this.serviceManager,
      this
    );

    this.serviceDeskFactory = config.public.serviceDeskFactory;
    if (config.public.serviceDeskFactory) {
      // A custom service desk factory was provided so use that to create the service desk.
      const parameters: ServiceDeskFactoryParameters = {
        callback: this.serviceDeskCallback,
        instance,
        persistedState: serviceDeskState,
      };
      const serviceDesk = await config.public.serviceDeskFactory(parameters);
      if (this.serviceManager.isShutdown) {
        this.serviceDesk = DISCONNECTED_DESK;
        return;
      }
      this.serviceDesk = serviceDesk;
      validateCustomServiceDesk(this.serviceDesk);
      debugLog('Initializing a custom service desk');
    }

    // If the service desk supports reconnecting, we don't need to show this warning.
    this.showLeaveWarning = !this.serviceDesk?.reconnect;
  }

  /**
   * Begins a chat between the current user and the currently configured service desk. This may not be called if
   * there is already a service desk being used.
   *
   * @param localConnectMessage The specific localMessage caused the connection to an agent. It will
   * contain specific information to send to the service desk as part of the connection. This can include things
   * like a message to display to a human agent.
   * @param originalMessage The full original message that this Connect to Agent item belongs to.
   * @param options `payload` seeds the pre-start event's `preStartChatPayload`.
   */
  public async startChat(
    localConnectMessage: LocalMessageItem<ConnectToHumanAgentItem> | null,
    originalMessage: Message,
    options?: Pick<StartConversationOptions, 'payload'>
  ): Promise<void> {
    // The catch below reports a failed start to the user; a start that can't begin is only logged.
    try {
      if (this.isPreparingStart) {
        throw new Error(
          'An agent chat is already starting, so this call started nothing.'
        );
      }
      this.isPreparingStart = true;
      try {
        await this.prepareToStartChat();
      } finally {
        this.isPreparingStart = false;
      }
    } catch (error) {
      consoleError('[startChat] The agent chat could not start.', error);
      throw error;
    }

    const { serviceManager } = this;
    // Set before the gate, so a second start made while a handler runs throws.
    this.chatStarted = true;
    const event = createPreStartChatEvent(originalMessage, options);
    const { endCount } = this;
    const isCurrent = () => this.endCount === endCount;
    const outcome = await serviceManager.eventBus.gate(
      event,
      serviceManager.instance,
      isCurrent
    );
    if (!isCurrent()) {
      // An end came while the handlers ran. It fired the end event, and a chat started since keeps its state.
      return;
    }
    if (outcome.kind !== 'accepted') {
      // A stopped start, canceled or failed, still ends the request it began.
      this.chatStarted = false;
      if (outcome.kind === 'failed') {
        // A second start is rejected until this one has backed out, so this one's end doesn't end it.
        this.isPreparingStart = true;
        try {
          await this.addConnectingError();
        } finally {
          this.isPreparingStart = false;
        }
      }
      serviceManager.store.dispatch(setIsConnecting(false, null));
      this.fireEndChat(false, true);
      if (outcome.kind === 'failed') {
        throw outcome.error;
      }
      return;
    }

    this.startCount += 1;
    try {
      this.isHumanAgentTyping = false;
      this.clearUploadingFiles();

      const agentJoinTimeout =
        serviceManager.store.getState().config.public.serviceDesk
          ?.agentJoinTimeoutSeconds;
      // Shutdown can land while the pre-start handlers run.
      if (agentJoinTimeout && !this.serviceManager.isShutdown) {
        this.waitingForHumanAgentJoinedTimer = setTimeout(
          () => this.handleHumanAgentJoinedTimeout(),
          agentJoinTimeout * 1000
        );
      }

      // A start from code has no card; the connecting state shows without one.
      serviceManager.store.dispatch(
        setIsConnecting(true, localConnectMessage?.ui_state.id ?? null)
      );

      await this.serviceDesk.startChat(originalMessage as MessageResponse, {
        preStartChatPayload: event.preStartChatPayload,
      });
    } catch (error) {
      consoleError(
        '[startChat] An error with the service desk occurred.',
        error
      );
      // An end that came first clears the chat and fires the end event, and a chat started since keeps its state.
      if (isCurrent()) {
        await this.abandonFailedStart(error);
      }
      throw error;
    }
  }

  /**
   * Backs out of a start the desk failed: shows the connecting error and stops
   * connecting.
   */
  private async abandonFailedStart(error: unknown) {
    // If it failed to start, then stop connecting and clear the service desk.
    if (this.serviceDeskCallback) {
      await this.serviceDeskCallback.setErrorStatus({
        type: ErrorType.CONNECTING,
        logInfo: error,
      });
    }

    this.serviceManager.store.dispatch(setIsConnecting(false, null));
    this.chatStarted = false;
    this.cancelHumanAgentJoinedTimer();
  }

  /**
   * Ends the chat because the desk couldn't connect, and shows the connecting error. The desk already treats the chat as
   * over, so it isn't told. An agent may have joined before the failure, so a user's end may be waiting on its
   * `pre:endChat` handlers; that end then does nothing.
   */
  async endFailedConnection(messageToUser?: string) {
    if (this.isTellingDesk) {
      // The end under way clears the chat and fires the end event.
      return;
    }
    const { store } = this.serviceManager;
    const { isConnecting } = store.getState().humanAgentState;
    // Over before the error is added, so no end or second failure in that time ends the chat again.
    this.endCount += 1;
    this.chatStarted = false;
    this.cancelHumanAgentJoinedTimer();
    this.clearUploadingFiles();
    // A new start waits until this one has backed out, so the cleanup below doesn't clear it.
    this.isPreparingStart = true;
    try {
      await this.addConnectingError(messageToUser);
    } finally {
      this.isPreparingStart = false;
    }

    if (this.persistedHumanAgentState().isConnected) {
      this.isHumanAgentTyping = false;
      this.closeScreenShareRequestPanel(ScreenShareState.CANCELLED);
      store.dispatch(endChat());
    } else {
      store.dispatch(setIsConnecting(false, null));
    }
    this.fireEndChat(false, isConnecting);
  }

  /**
   * Adds the inline error that says the chat couldn't connect to an agent, with the desk's own text when it gave one.
   */
  async addConnectingError(messageToUser?: string) {
    const { languagePack } = this.serviceManager.store.getState();
    const { originalMessage, localMessage } = createLocalMessageForInlineError(
      messageToUser || languagePack.errors_connectingToHumanAgent
    );
    await addMessages(
      [toPair([localMessage], originalMessage)],
      !this.isSuspended(),
      this.serviceManager
    );
  }

  /**
   * `serviceDesk.startConversation()`. With `messageID`, starts the chat that
   * response's first `connect_to_agent` card would. With none, starts one from
   * a code-made response holding a bare `connect_to_agent` item. That response
   * isn't added to the conversation, so no card shows. Unlike the card, it
   * never ends a suspended conversation: that's for the host to do.
   */
  public async startConversation(
    options: StartConversationOptions = {}
  ): Promise<void> {
    if (this.chatStarted || this.isPreparingStart) {
      throw new Error(
        'A conversation with a human agent is already connecting, connected, or suspended, so startConversation started nothing. Call serviceDesk.endConversation() first.'
      );
    }
    const { messageID } = options;
    let localItem: LocalMessageItem<ConnectToHumanAgentItem> | null = null;
    let message: Message;
    if (messageID === undefined) {
      message = createMessageResponseForItem<ConnectToHumanAgentItem>({
        response_type: MessageResponseTypes.CONNECT_TO_HUMAN_AGENT,
      });
    } else {
      const state = this.serviceManager.store.getState();
      message = state.allMessagesByID[messageID];
      localItem = isResponse(message)
        ? state.assistantMessageState.localMessageIDs
            .map((id) => state.allMessageItemsByID[id])
            .find(
              (item): item is LocalMessageItem<ConnectToHumanAgentItem> =>
                item?.fullMessageID === messageID &&
                isConnectToHumanAgent(item.item)
            )
        : undefined;
      if (!localItem) {
        throw new Error(
          `No response with a connect_to_agent item has the ID "${messageID}", so startConversation started nothing.`
        );
      }
    }
    // The connecting state shows in the conversation, not on the home screen.
    this.serviceManager.view?.current?.messaging.closeHomeScreenIfOpen?.();
    return this.startChat(localItem, message, options);
  }

  /** The last end asked for. An end from {@link endChat} waits for it, so the desk hears one end. */
  private endingNow: Promise<void> | null = null;

  /** An end from {@link endChat}, running now. Its `pre:endChat` handlers may still cancel it. */
  private userEnding: Promise<void> | null = null;

  /**
   * The time the end in {@link userEnding} has for its message's handlers: no limit, until an end no handler can stop
   * waits for it.
   */
  private userEndBudget: OpenCleanupBudget | null = null;

  /** An end no handler can stop, running now: the agent's or a restart's. */
  private forcedEnding: Promise<void> | null = null;

  /** An end past its `pre:endChat` handlers, telling the desk and clearing the chat. */
  private deskEnding: Promise<void> | null = null;

  /** True while an end past its handlers tells the desk and adds its message, before it clears the chat. */
  private isTellingDesk = false;

  /**
   * Changes when an end gets past its handlers, again when that end has cleared the chat, and when a connection fails.
   * Work that waits, such as an end, a start, or a send, reads it first and stops if it changed meanwhile: its chat
   * ended, and a chat started since isn't the one it was for.
   */
  private endCount = 0;

  /** Counts the chats that got past their `pre:startChat` handlers. */
  private startCount = 0;

  /** A destroy's end; an end asked for meanwhile waits for it instead. */
  private endingOnDestroy: Promise<void> | null = null;

  /**
   * Checks that a new agent chat can start, ending a suspended one first. Throws when it can't.
   */
  private async prepareToStartChat() {
    if (!this.serviceDesk) {
      // No service desk connected.
      throw new Error('A service desk has not been configured.');
    }

    if (
      this.serviceManager.store.getState().persistedToBrowserStorage
        .humanAgentState.isSuspended
    ) {
      // If the user is currently engaged in a conversation with an agent that is suspended and we start a new chat, we
      // need to end the current conversation first. We do still want to generate the "agent left" message however but
      // not the "bot return" message that occurs on a delay.
      await this.endChat(true, true, false);
    }

    if (this.chatStarted) {
      throw new Error(
        'A chat is already running. A call to endChat must be made before a new chat can start.'
      );
    }
  }

  /** A `pre:endChat` event, with no payload yet. */
  private createPreEndChatEvent(
    endedByHumanAgent: boolean
  ): BusEventHumanAgentPreEndChat {
    return {
      type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      endedByHumanAgent,
      preEndChatPayload: null as unknown,
    };
  }

  /**
   * Fires the {@link BusEventType.HUMAN_AGENT_END_CHAT} notice.
   */
  fireEndChat(endedByHumanAgent: boolean, requestCancelled: boolean) {
    this.serviceManager.eventBus.notify(
      {
        type: BusEventType.HUMAN_AGENT_END_CHAT,
        endedByHumanAgent,
        requestCancelled,
      },
      this.serviceManager.instance
    );
  }

  /**
   * Tells the service desk to terminate the chat.
   *
   * @param endedByUser Indicates if the chat is being ended as a result of the user or if it was ended
   * programmatically from an instance method.
   * @param showHumanAgentLeftMessage Indicates if the chat should show the "agent left" message.
   * @param showAssistantReturnMessage Indicates if the chat should show the "bot return" message.
   * @returns Returns a Promise that resolves when the service desk has successfully handled the call.
   */
  public endChat(
    endedByUser: boolean,
    showHumanAgentLeftMessage = true,
    showAssistantReturnMessage = true
  ): Promise<void> {
    const { endCount } = this;
    return this.trackEnd(async () => {
      if (this.endCount !== endCount) {
        // The end this one waited for ended the chat, and a chat started since isn't the one it was asked to end.
        return undefined;
      }
      const budget = createOpenCleanupBudget();
      this.userEndBudget = budget;
      const ending = this.runEndChat(
        endedByUser,
        showHumanAgentLeftMessage,
        showAssistantReturnMessage,
        budget
      );
      this.userEnding = ending;
      const done = () => {
        if (this.userEnding === ending) {
          this.userEnding = null;
          this.userEndBudget = null;
        }
      };
      ending.then(done, done);
      return ending;
    });
  }

  /** @see HumanAgentService.endChatForRestart */
  public endChatForRestart(): Promise<void> {
    return this.forceEnd(false);
  }

  /** Ends the chat because the agent ended it. No handler can stop it. */
  endChatByAgent(): Promise<void> {
    return this.forceEnd(true);
  }

  /**
   * Runs an end no handler can stop. When a destroy's end, another forced end, or an end telling the desk is running,
   * it waits for that one instead. A forced end or a destroy's end waits at most 5 seconds in all for its handlers:
   * `pre:endChat`, and for an end by the agent, `human_agent:pre:receive` for the "agent ended" message. When it waits
   * for an end from {@link endChat}, that end's handlers get at most 5 seconds from then.
   */
  private forceEnd(endedByHumanAgent: boolean): Promise<void> {
    if (this.endingOnDestroy) {
      return this.endingOnDestroy;
    }
    const running = this.waitForRunningEnd();
    if (running) {
      return running;
    }
    const ending = this.endChatForCleanup(endedByHumanAgent);
    this.forcedEnding = ending;
    // An end from endChat asked for meanwhile waits for this one.
    this.endingNow = ending;
    const done = () => {
      if (this.forcedEnding === ending) {
        this.forcedEnding = null;
      }
      if (this.endingNow === ending) {
        this.endingNow = null;
      }
    };
    ending.then(done, done);
    return ending;
  }

  /**
   * Waits for a forced end, or an end telling the desk, when one is running. Never rejects. A forced end has its own 5
   * seconds. One from {@link endChat} may take any time while nothing waits for it, so its 5 seconds start here.
   */
  private waitForRunningEnd(): Promise<void> | undefined {
    if (this.forcedEnding) {
      return this.forcedEnding.catch(ignoreError);
    }
    if (!this.deskEnding) {
      return undefined;
    }
    const budget = startCleanupBudget();
    this.userEndBudget?.limitTo(budget);
    return this.deskEnding.catch(ignoreError).finally(() => budget.stop());
  }

  /**
   * Runs an end from {@link endChat}, or waits for the destroy's end when one is running. An end asked for while
   * another runs starts once that one settles, so the desk hears one end.
   */
  private trackEnd(run: () => Promise<void>): Promise<void> {
    if (this.endingOnDestroy) {
      return this.endingOnDestroy;
    }
    const ending = this.endingNow
      ? this.endingNow.catch(ignoreError).then(run)
      : run();
    this.endingNow = ending;
    const done = () => {
      if (this.endingNow === ending) {
        this.endingNow = null;
      }
    };
    ending.then(done, done);
    return ending;
  }

  private async runEndChat(
    endedByUser: boolean,
    showHumanAgentLeftMessage: boolean,
    showAssistantReturnMessage: boolean,
    budget: CleanupBudget
  ): Promise<void> {
    if (!this.chatStarted || !this.serviceDesk) {
      // Already ended or no service desk.
      return;
    }

    const { isConnected } = this.persistedHumanAgentState();
    const endCount = this.endCount;
    let event: BusEventHumanAgentPreEndChat;
    if (isConnected) {
      event = this.createPreEndChatEvent(false);
      const outcome = await this.serviceManager.eventBus.gate(
        event,
        this.serviceManager.instance
      );
      if (outcome.kind === 'failed') {
        throw outcome.error;
      }
      if (outcome.kind === 'canceled') {
        return;
      }
      if (this.endCount !== endCount) {
        // An end no handler can stop, or a failed connection, got there while the handlers ran.
        await this.deskEnding?.catch(ignoreError);
        return;
      }
    }

    const endMessageType = endedByUser ? USER_ENDED_CHAT : CHAT_WAS_ENDED;
    await this.doEndChat(
      false,
      event?.preEndChatPayload,
      showHumanAgentLeftMessage,
      showAssistantReturnMessage,
      endMessageType,
      budget
    );
  }

  /**
   * Ends the agent chat as cleanup the chat must finish: when the agent ends it, on a restart, and on destroy.
   * `pre:endChat` still fires so handlers can set the payload, but `cancel` is ignored and the chat waits at most
   * 5 seconds for them. A payload set after that isn't used. An end by the agent shows the "agent ended" and
   * "assistant returned" messages; the chat's own ends show neither. The "agent ended" message's
   * `human_agent:pre:receive` handlers get what is left of the same 5 seconds, counting the desk's end call. When it
   * runs out, the message shows without their edits and the chat ends.
   *
   * An end from {@link endChat} running meanwhile goes first, within the same 5 seconds, its message's handlers
   * included. If it ends the chat, this end fires nothing; if its handlers cancel it, this one fires `pre:endChat` with
   * the time left.
   */
  private async endChatForCleanup(endedByHumanAgent: boolean): Promise<void> {
    if (!this.chatStarted || !this.serviceDesk) {
      return;
    }
    const endCount = this.endCount;
    let preEndChatPayload: unknown;
    let budget: CleanupBudget | undefined;
    try {
      if (endedByHumanAgent || this.persistedHumanAgentState().isConnected) {
        budget = startCleanupBudget();
        if (this.userEnding) {
          this.userEndBudget?.limitTo(budget);
          await Promise.race([
            this.userEnding.catch(ignoreError),
            budget.spent,
          ]);
        }
        if (this.endCount === endCount && this.chatStarted) {
          const event = this.createPreEndChatEvent(endedByHumanAgent);
          const outcome = await this.serviceManager.eventBus.gateForCleanup(
            event,
            this.serviceManager.instance,
            budget
          );
          if (outcome !== 'timedOut') {
            ({ preEndChatPayload } = event);
          }
        }
        if (this.endCount !== endCount || !this.chatStarted) {
          // Another end got past its handlers first, so the desk hears that one. It may have started after the wait
          // above, so its message's handlers get the limit here too.
          this.userEndBudget?.limitTo(budget);
          await this.deskEnding?.catch(ignoreError);
          return;
        }
      }
      await this.doEndChat(
        endedByHumanAgent,
        preEndChatPayload,
        endedByHumanAgent,
        endedByHumanAgent,
        endedByHumanAgent ? HUMAN_AGENT_ENDED_CHAT : USER_ENDED_CHAT,
        budget
      );
    } finally {
      budget?.stop();
    }
  }

  /** @see HumanAgentService.endChatOnDestroy */
  endChatOnDestroy(): Promise<void> | undefined {
    // At once, as a shutdown cancels it, not after the end's events.
    this.closeScreenShareRequestPanel(ScreenShareState.CANCELLED);
    // Live as a restart reads it: a start still in its pre-start handlers
    // hasn't reached the desk, and shutdown's desk swap stops it there.
    const { isConnecting } =
      this.serviceManager.store.getState().humanAgentState;
    const { isConnected } = this.persistedHumanAgentState();
    const live =
      this.chatStarted && this.serviceDesk && (isConnected || isConnecting);
    if (!live && !this.forcedEnding && !this.deskEnding) {
      return undefined;
    }
    this.endingOnDestroy = this.endStartedChatOnDestroy();
    return this.endingOnDestroy;
  }

  private async endStartedChatOnDestroy() {
    // A forced end or an end telling the desk goes first, so the desk hears
    // one end. An end from endChat still in its pre:endChat handlers gets
    // only the cleanup's 5 seconds; endChatForCleanup waits for it.
    await this.waitForRunningEnd();
    await this.endChatForCleanup(false);
  }

  /**
   * Ends the chat with the desk and clears its state. A forced end or destroy asked for meanwhile waits for it. The end
   * message's `human_agent:pre:receive` handlers get only the time left in `budget`; without one, they have no limit.
   */
  doEndChat(
    endedByHumanAgent: boolean,
    preEndChatPayload: unknown,
    showHumanAgentLeftMessage: boolean,
    showAssistantReturnMessage: boolean,
    agentEndChatMessageType: HumanAgentMessageType,
    budget?: CleanupBudget
  ): Promise<void> {
    this.endCount += 1;
    const ending = this.endWithDesk(
      endedByHumanAgent,
      preEndChatPayload,
      showHumanAgentLeftMessage,
      showAssistantReturnMessage,
      agentEndChatMessageType,
      budget
    );
    this.deskEnding = ending;
    const done = () => {
      if (this.deskEnding === ending) {
        this.deskEnding = null;
      }
    };
    ending.then(done, done);
    return ending;
  }

  private async endWithDesk(
    endedByHumanAgent: boolean,
    preEndChatPayload: unknown,
    showHumanAgentLeftMessage: boolean,
    showAssistantReturnMessage: boolean,
    agentEndChatMessageType: HumanAgentMessageType,
    budget: CleanupBudget | undefined
  ): Promise<void> {
    const { isConnected } = this.persistedHumanAgentState();
    const wasSuspended = this.isSuspended();

    this.cancelHumanAgentJoinedTimer();
    this.closeScreenShareRequestPanel(ScreenShareState.CANCELLED);

    this.isTellingDesk = true;
    try {
      await this.endServiceDeskChat(endedByHumanAgent, preEndChatPayload);

      if (isConnected && showHumanAgentLeftMessage) {
        const { responseUserProfile } = this.persistedHumanAgentState();
        await addHumanAgentStatusMessage(
          agentEndChatMessageType,
          responseUserProfile,
          true,
          wasSuspended,
          this.serviceManager,
          budget
        );
      }
    } finally {
      this.isTellingDesk = false;
    }

    // Again, for work that began while the desk was told, such as a status note.
    this.endCount += 1;
    this.chatStarted = false;
    this.isHumanAgentTyping = false;
    this.clearUploadingFiles();
    this.serviceManager.store.dispatch(endChat());

    this.fireEndChat(endedByHumanAgent, !isConnected);

    // A restart that waits for this end clears the conversation next.
    const { isRestarting } = this.serviceManager.store.getState();
    if (isConnected && showAssistantReturnMessage && !isRestarting) {
      await addAssistantReturnMessage(
        BOT_RETURN_DELAY,
        wasSuspended,
        this.serviceManager
      );
    }
  }

  /**
   * Tells the service desk the chat has ended, waiting at most {@link END_CHAT_TIMEOUT_MS}. An error is logged, not
   * thrown.
   */
  private async endServiceDeskChat(
    endedByHumanAgent: boolean,
    preEndChatPayload: unknown
  ) {
    try {
      await resolveOrTimeout(
        this.serviceDesk.endChat({ endedByHumanAgent, preEndChatPayload }),
        END_CHAT_TIMEOUT_MS
      );
    } catch (error) {
      consoleError(
        '[doEndChat] An error with the service desk occurred.',
        error
      );
    }
  }

  /**
   * Sends a message to the agent in the service desk. A `human_agent:pre:send` handler can
   * cancel it.
   *
   * @param text The message from the user.
   * @param uploads An optional set of files to upload.
   * @returns Returns a Promise that resolves when the service desk has successfully handled the call.
   */
  public async sendMessageToAgent(
    text: string,
    uploads: FileUpload[],
    displayContent?: JSONContent
  ): Promise<void> {
    if (!this.serviceDesk || !this.chatStarted) {
      // No service desk connected.
      return;
    }

    const { serviceManager } = this;
    deepFreeze(uploads);

    const originalMessage = createMessageRequestForText(text, displayContent);
    originalMessage.input.agent_message_type = FROM_USER;

    const { pendingStructuredData } =
      serviceManager.store.getState().humanAgentState.inputState;

    if (pendingStructuredData && !originalMessage.input.structured_data) {
      originalMessage.input.structured_data = cloneDeep(pendingStructuredData);
    }

    serviceManager.store.dispatch(actions.clearStructuredData(true));

    // Handlers can edit the message before it shows or reaches the desk, except its ID.
    const { id } = originalMessage;
    const { endCount } = this;
    const outcome = await serviceManager.eventBus.gate(
      {
        type: BusEventType.HUMAN_AGENT_PRE_SEND,
        data: originalMessage,
        files: uploads,
      },
      serviceManager.instance,
      () => this.endCount === endCount
    );
    // The input that sends to an agent has no Promise to reject, so a failure the gate logged ends here. So does a
    // message whose chat ended while the handlers ran: a chat started since isn't the one it was written for.
    if (outcome.kind !== 'accepted') {
      return;
    }
    try {
      keepMessageID(originalMessage, id, BusEventType.HUMAN_AGENT_PRE_SEND);
    } catch (error) {
      consoleError('The chat did not send the message to the agent.', error);
      return;
    }
    const sent = frozenCopy(originalMessage);

    // Add the outgoing message to the store immediately.
    const textMessage: LocalMessageItem<TextItem> = inputItemToLocalItem(
      originalMessage,
      originalMessage.input.text
    );
    const localMessageID = textMessage.ui_state.id;

    const pairs: LocalAndOriginalMessagesPair[] = [];

    if (textMessage.item.text) {
      pairs.push(toPair([textMessage], originalMessage));
    }

    // Add a message for each file upload.
    uploads.forEach((upload) => {
      // Note that we're going to reuse the file ID for the MessageRequest and LocalMessage to make it easier to
      // locate the objects when we need to update their states.
      const uploadOriginalMessage = createMessageRequestForFileUpload(upload);
      const uploadLocalMessage: LocalMessageItem = inputItemToLocalItem(
        uploadOriginalMessage,
        uploadOriginalMessage.input.text,
        upload.id
      );
      pairs.push(toPair([uploadLocalMessage], uploadOriginalMessage));

      this.uploadingFiles.add(upload.id);
    });
    this.serviceManager.store.dispatch(
      updateFilesUploadInProgress(this.uploadingFiles.size > 0)
    );

    // A send with no text shows only its files, so its error state shows on them.
    const shownIDs = textMessage.item.text
      ? [originalMessage.id]
      : uploads.map((upload) => upload.id);
    const writes = shownIDs.map((shownID) => ({
      shownID,
      write: serviceManager.messageCoordinator.trackIncomingWrite(shownID),
    }));
    const setCurrentMessageErrorState = (errorState: MessageErrorState) => {
      const { allMessagesByID } = serviceManager.store.getState();
      writes.forEach(({ shownID, write }) => {
        // The desk marks a file complete here only when its upload failed. That error stays, whatever the send does.
        const uploadFailed =
          allMessagesByID[shownID]?.history?.file_upload_status ===
          FileStatusValue.COMPLETE;
        if (write.isCurrent() && !uploadFailed) {
          this.setMessageErrorState(shownID, errorState);
        }
      });
    };
    try {
      await addMessages(pairs, !this.isSuspended(), serviceManager);

      const generation = serviceManager.messageCoordinator.currentGeneration;
      serviceManager.messageCoordinator.requestStarted(
        originalMessage.id,
        generation
      );

      // Start some timeouts to display a warning or error if the service desk doesn't indicate if the message was
      // sent successfully (or it failed).
      let messageSucceeded = false;
      let messageFailed = false;
      let failure: ReturnType<typeof serviceManager.messageCoordinator.fail>;
      const reportFailure = (deskError?: { thrown: unknown }) => {
        if (messageSucceeded || messageFailed) {
          return;
        }
        messageFailed = true;
        failure = serviceManager.messageCoordinator.fail(
          {
            errorType: OnErrorType.MESSAGE_COMMUNICATION,
            message: deskError
              ? 'The service desk could not send the message, so the chat marked it failed.'
              : 'The service desk did not confirm that the message was sent, so the chat marked it failed.',
            ...(deskError && { otherData: deskError.thrown }),
            messageID: originalMessage.id,
          },
          generation
        );
      };
      this.startSendTimer(() => {
        if (!messageSucceeded && !messageFailed) {
          setCurrentMessageErrorState(MessageErrorState.RETRYING);
        }
      }, SEND_TIMEOUT_WARNING_MS);
      this.startSendTimer(() => {
        if (!messageSucceeded && !messageFailed) {
          setCurrentMessageErrorState(MessageErrorState.FAILED);
          reportFailure();
        }
      }, SEND_TIMEOUT_ERROR_MS);

      const additionalData: AdditionalDataToAgent = {
        filesToUpload: uploads,
      };

      try {
        // Send the message to the service desk.
        await this.serviceDesk.sendMessageToAgent(
          originalMessage,
          localMessageID,
          additionalData
        );
      } catch (error) {
        reportFailure({ thrown: error });
        consoleError(
          '[sendMessageToAgent] An error with the service desk occurred.',
          error
        );
        setCurrentMessageErrorState(MessageErrorState.FAILED);
        return;
      }
      messageSucceeded = true;
      serviceManager.messageCoordinator.clearFailure(failure);
      serviceManager.messageCoordinator.requestFinished(
        originalMessage.id,
        generation
      );
      setCurrentMessageErrorState(MessageErrorState.NONE);

      serviceManager.eventBus.notify(
        { type: BusEventType.HUMAN_AGENT_SEND, data: sent, files: uploads },
        serviceManager.instance
      );
    } finally {
      writes.forEach(({ write }) => write.release());
    }
  }

  /**
   * Indicates that the user has selected some files to be uploaded but that the user has not yet chosen to send
   * them to the agent.
   */
  public filesSelectedForUpload(uploads: FileUpload[]) {
    if (!this.serviceDesk || !this.chatStarted) {
      // No service desk connected.
      return;
    }

    try {
      this.serviceDesk.filesSelectedForUpload?.(uploads);
    } catch (error) {
      consoleError(
        '[userReadMessages] An error with the service desk occurred.',
        error
      );
    }
  }

  /**
   * Informs the service desk that the user has read all the messages that have been sent by the service desk.
   */
  public async userReadMessages(): Promise<void> {
    if (!this.serviceDesk || !this.chatStarted) {
      // No service desk connected.
      return;
    }

    try {
      await this.serviceDesk.userReadMessages();
    } catch (error) {
      consoleError(
        '[userReadMessages] An error with the service desk occurred.',
        error
      );
    }
  }

  /**
   * Checks if any agents are online and ready to communicate with the user. This function will time out after 5
   * seconds and will return false when that happens.
   *
   * @param connectMessage The message that contains the transfer_info object that may be used by the service desk,
   * so it can perform a more specific check.
   */
  public async checkAreAnyHumanAgentsOnline(
    connectMessage: MessageResponse
  ): Promise<HumanAgentsOnlineStatus> {
    let resultValue: HumanAgentsOnlineStatus;
    const initialRestartCount = this.serviceManager.restartCount;

    if (!this.serviceDesk?.areAnyAgentsOnline) {
      resultValue = HumanAgentsOnlineStatus.UNKNOWN;
    } else {
      try {
        const timeoutSeconds =
          this.serviceManager.store.getState().config.public.serviceDesk
            ?.availabilityTimeoutSeconds;
        const timeout = timeoutSeconds
          ? timeoutSeconds * 1000
          : AVAILABILITY_TIMEOUT_MS;
        const result = await resolveOrTimeout(
          this.serviceDesk.areAnyAgentsOnline(connectMessage),
          timeout
        );

        if (result === true) {
          resultValue = HumanAgentsOnlineStatus.ONLINE;
        } else if (result === false) {
          resultValue = HumanAgentsOnlineStatus.OFFLINE;
        } else {
          // Any other value for result will return an unknown status.
          resultValue = HumanAgentsOnlineStatus.UNKNOWN;
        }
      } catch (error) {
        consoleError('Error attempting to get agent availability', error);
        // If we fail to get an answer we'll just return false to indicate that no agents are available.
        resultValue = HumanAgentsOnlineStatus.OFFLINE;
      }
    }

    if (initialRestartCount === this.serviceManager.restartCount) {
      this.serviceManager.eventBus.notify(
        {
          type: BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE,
          areAnyAgentsOnline: resultValue,
        },
        this.serviceManager.instance
      );
    }

    return resultValue;
  }

  /**
   * Handles a "connect_to_agent" item: checks whether any human agents are online, with
   * the loading indicator up while it waits, records the result on the message, and
   * starts the chat right away when the configuration skips the connect card. With no
   * service desk configured, it reports an integration error and records that instead.
   *
   * @param localMessageItem The local item for the "connect_to_agent" item.
   * @param fullMessage The message the item belongs to.
   * @param config The configuration to act on.
   * @param initialRestartCount The restart count when the message arrived. The result is
   * dropped when the conversation restarted while the check was pending.
   */
  async handleConnectToHumanAgent(
    localMessageItem: LocalMessageItem,
    fullMessage: MessageResponse,
    config: ConversationAppConfig,
    initialRestartCount: number,
    isCurrent: () => boolean = () => true
  ) {
    const { store } = this.serviceManager;
    const canApply = () =>
      initialRestartCount === this.serviceManager.restartCount && isCurrent();
    if (!canApply()) {
      return;
    }

    this.changeViewLoadingCounter(1);
    let agentAvailability: HumanAgentsOnlineStatus;
    try {
      if (!canApply()) {
        return;
      }
      if (!hasServiceDesk(config)) {
        this.serviceManager.actions.errorOccurred({
          errorType: OnErrorType.INTEGRATION_ERROR,
          message:
            'Web chat received a "connect_to_agent" message but there is no service desk configured. Check your chat configuration.',
        });
        if (!canApply()) {
          return;
        }
        store.dispatch(
          actions.setMessageUIStateInternalProperty(
            localMessageItem.fullMessageID,
            'agent_no_service_desk',
            true
          )
        );
      }
      if (!canApply()) {
        return;
      }
      agentAvailability = await this.checkAreAnyHumanAgentsOnline(fullMessage);
      if (!canApply()) {
        return;
      }
      store.dispatch(
        actions.setMessageUIStateInternalProperty(
          localMessageItem.fullMessageID,
          'agent_availability',
          agentAvailability
        )
      );
    } finally {
      // Removal leaves this operation's loading counter active; restart resets it.
      if (initialRestartCount === this.serviceManager.restartCount) {
        this.changeViewLoadingCounter(-1);
      }
    }

    if (
      canApply() &&
      config.public.serviceDesk?.skipConnectHumanAgentCard &&
      agentAvailability === HumanAgentsOnlineStatus.ONLINE
    ) {
      // startChat logs every failure, and reports a failed start to the user and ends the request itself.
      this.serviceManager.humanAgentService
        .startChat(localMessageItem, fullMessage)
        .catch(() => {});
    }
  }

  /**
   * Tells the service desk if a user has started or stopped typing.
   *
   * @param isTyping If true, indicates that the user is typing. False indicates the user has stopped typing.
   */
  public async userTyping(isTyping: boolean): Promise<void> {
    if (!this.serviceDesk || !this.chatStarted) {
      // No service desk connected.
      return;
    }

    try {
      await this.serviceDesk.userTyping?.(isTyping);
    } catch (error) {
      consoleError(
        '[userTyping] An error with the service desk occurred.',
        error
      );
    }
  }

  /**
   * Sets the error state for the message with the given id.
   *
   * @param messageID The `id` of the message to set the state for.
   * @param errorState The state to set of the message.
   */
  setMessageErrorState(messageID: string, errorState: MessageErrorState) {
    this.serviceManager.store.dispatch(
      actions.setMessageErrorState(messageID, errorState)
    );
  }

  /** Asks the attached view, if any, to move focus into the chat on the next task. */
  private requestViewFocus() {
    const view = this.serviceManager.view?.current;
    if (view) {
      setTimeout(() => view.humanAgent.requestFocus());
    }
  }

  /**
   * This is called when an agent fails to join a chat after a given period of time.
   */
  private async handleHumanAgentJoinedTimeout() {
    // Display an error to the user.
    const message =
      this.serviceManager.store.getState().languagePack
        .errors_noHumanAgentsJoined;
    const { originalMessage, localMessage } =
      createLocalMessageForInlineError(message);
    await addMessages(
      [toPair([localMessage], originalMessage)],
      !this.isSuspended(),
      this.serviceManager
    );

    // End the chat.
    this.endChat(false);
  }

  private startSendTimer(callback: () => void, delay: number) {
    // Shutdown can land while the message is being added.
    if (this.serviceManager.isShutdown) {
      return;
    }
    const timer = setTimeout(() => {
      this.sendTimers.delete(timer);
      callback();
    }, delay);
    this.sendTimers.add(timer);
  }

  /**
   * Disconnects from the service desk without ending the conversation there,
   * for a chat that shut down. Later calls go to a desk that does nothing, so
   * nothing ends the conversation or reconnects. The desk's own calls back do
   * nothing, and the join and send timers stop. A screen-share request still
   * waiting gets `CANCELLED`. Saved agent state stays, so a later mount
   * reconnects as it does after a page reload.
   */
  shutdown() {
    if (this.serviceDesk) {
      this.serviceDesk = DISCONNECTED_DESK;
    }
    this.cancelHumanAgentJoinedTimer();
    this.sendTimers.forEach((timer) => clearTimeout(timer));
    this.sendTimers.clear();
    this.abortScreenShareConsent();
    this.screenShareRequestPromise?.doResolve(ScreenShareState.CANCELLED);
    this.screenShareRequestPromise = null;
  }

  /** Stops tracking the files still uploading: the chat they belong to is over, or a new one starts. */
  private clearUploadingFiles() {
    this.uploadingFiles.clear();
    this.serviceManager.store.dispatch(updateFilesUploadInProgress(false));
  }

  /**
   * Cancels the agent joined timer if one is running.
   */
  cancelHumanAgentJoinedTimer() {
    if (this.waitingForHumanAgentJoinedTimer) {
      clearTimeout(this.waitingForHumanAgentJoinedTimer);
      this.waitingForHumanAgentJoinedTimer = null;
    }
  }

  /**
   * Informs the service desk of a change in the state of screen sharing from the user side.
   *
   * @param state The new state of the screen sharing.
   */
  async screenShareUpdateRequestState(state: ScreenShareState) {
    if (!this.persistedHumanAgentState().isConnected) {
      // Not connected to an agent.
      return;
    }

    this.closeScreenShareRequestPanel(state);

    let agentMessageType: HumanAgentMessageType;
    switch (state) {
      case ScreenShareState.ACCEPTED:
        agentMessageType = SHARING_ACCEPTED;
        break;
      case ScreenShareState.DECLINED:
        agentMessageType = SHARING_DECLINED;
        break;
      case ScreenShareState.CANCELLED:
        agentMessageType = SHARING_CANCELLED;
        break;
      case ScreenShareState.ENDED:
        agentMessageType = SHARING_ENDED;
        break;
      default:
        return;
    }

    // Display a message to the user.
    await this.addHumanAgentLocalMessage(agentMessageType);
  }

  /**
   * Informs the service desk that it should stop screen sharing.
   */
  async screenShareStop() {
    this.serviceManager.store.dispatch(setIsScreenSharing(false));
    await this.addHumanAgentLocalMessage(SHARING_ENDED);
    await this.serviceDesk?.screenShareStop?.();
  }

  /**
   * Called during the hydration process to allow the service to deal with hydration.
   */
  async handleHydration(
    allowReconnect: boolean,
    allowEndChatMessages: boolean
  ) {
    const { store } = this.serviceManager;

    let didReconnect = false;
    const { isConnected } = this.persistedHumanAgentState();

    if (isConnected) {
      this.chatStarted = true;

      if (allowReconnect && this.serviceDesk?.reconnect) {
        // If the user was previously connected to an agent, we need to see if we can reconnect the user to the agent.
        try {
          store.dispatch(setIsReconnecting(true));
          this.requestViewFocus();

          // Let the service desk do whatever it needs to do to reconnect.
          didReconnect = await this.serviceDesk.reconnect();
        } catch (error) {
          consoleError(`Error while trying to reconnect to an agent.`, error);
        }
      }

      store.dispatch(setIsReconnecting(false));

      if (!this.persistedHumanAgentState().isConnected) {
        // The user may have disconnected while waiting for the reconnect in which case, just stop what we're doing.
        this.chatStarted = false;
        return;
      }

      this.requestViewFocus();

      if (!didReconnect) {
        await this.endChatAfterFailedReconnect(allowEndChatMessages);
      } else {
        this.showLeaveWarning = false;
      }
    }
  }

  /**
   * Ends a saved agent conversation that didn't reconnect, with the "end chat"
   * messages when `allowEndChatMessages` is set.
   */
  private async endChatAfterFailedReconnect(allowEndChatMessages: boolean) {
    this.chatStarted = false;
    this.endCount += 1;
    const wasSuspended = this.isSuspended();
    // A screen-share request made during the reconnect ends with the chat.
    if (this.screenShareRequestPromise) {
      this.closeScreenShareRequestPanel(ScreenShareState.CANCELLED);
    }
    this.serviceManager.store.dispatch(endChat());

    if (allowEndChatMessages) {
      // If we didn't reconnect, then show the "end chat" messages to the user.
      const { responseUserProfile } = this.persistedHumanAgentState();
      await addHumanAgentStatusMessage(
        HumanAgentMessageType.CHAT_WAS_ENDED,
        responseUserProfile,
        false,
        wasSuspended,
        this.serviceManager
      );
      await addAssistantReturnMessage(0, wasSuspended, this.serviceManager);
    }
  }

  /**
   * Closes the screen share request panel and completes the promise waiting on it.
   */
  closeScreenShareRequestPanel(state: ScreenShareState) {
    // A host still deciding learns the request ended without its answer.
    this.abortScreenShareConsent();
    this.serviceManager.store.dispatch(setShowScreenShareRequest(false));

    // If someone is waiting on the Promise, then resolve it.
    if (this.screenShareRequestPromise) {
      this.screenShareRequestPromise.doResolve(state);
      this.screenShareRequestPromise = null;
    }
    this.serviceManager.store.dispatch(
      setIsScreenSharing(state === ScreenShareState.ACCEPTED)
    );
  }

  /**
   * Asks the host's `onScreenShareRequest` to answer `request`. An answer that
   * comes after the request ended is ignored. A throw, a rejection, or any
   * other value answers `DECLINED`, with one console error.
   */
  async askHostForScreenShare(
    onScreenShareRequest: ScreenShareRequestHook,
    request: ResolvablePromise<ScreenShareState>
  ) {
    const controller = new AbortController();
    this.screenShareAbortController = controller;
    let answer: unknown;
    let failed = false;
    try {
      answer = await new Promise((resolve) => {
        resolve(onScreenShareRequest({ signal: controller.signal }));
      });
    } catch (error) {
      failed = true;
      answer = error;
    }
    if (
      controller.signal.aborted ||
      this.screenShareAbortController !== controller ||
      this.screenShareRequestPromise !== request
    ) {
      return;
    }
    this.screenShareAbortController = null;
    if (failed) {
      consoleError(
        'serviceDesk.onScreenShareRequest failed, so the chat declined the screen share.',
        answer
      );
    } else if (!isScreenShareAnswer(answer)) {
      consoleError(
        'serviceDesk.onScreenShareRequest resolved with a value other than ACCEPTED, DECLINED, or CANCELLED, so the chat declined the screen share.',
        answer
      );
    }
    await this.screenShareUpdateRequestState(
      !failed && isScreenShareAnswer(answer)
        ? answer
        : ScreenShareState.DECLINED
    );
  }

  /** Aborts the signal of a host still deciding on a screen share, if any. */
  private abortScreenShareConsent() {
    this.screenShareAbortController?.abort();
    this.screenShareAbortController = null;
  }

  /**
   * Checks for a message whose `pre:receive` handlers are about to run. `isCurrent` is false once its chat ends.
   * `canShow` stays true after that, until the conversation restarts or clears, or another chat starts.
   */
  watchChat() {
    const { endCount, startCount, serviceManager } = this;
    const { restartCount } = serviceManager;
    // A restart ends the chat before it clears the conversation, so what the desk sends then belongs to the old one.
    const { isRestarting } = serviceManager.store.getState();
    const isCurrent = () => this.endCount === endCount;
    const canShow = () =>
      isCurrent() ||
      (!isRestarting &&
        serviceManager.restartCount === restartCount &&
        this.startCount === startCount);
    return { isCurrent, canShow };
  }

  /**
   * Adds a local agent message, unless its chat ends while its `pre:receive` handlers run. With `showAfterEnd`, it then
   * still shows as an agent's message does; see {@link watchChat}.
   *
   * @returns False when the chat ended meanwhile, so the caller leaves the state of a chat started since alone.
   */
  async addHumanAgentLocalMessage(
    agentMessageType: HumanAgentMessageType,
    responseUserProfile?: ResponseUserProfile,
    fireEvents = true,
    showAfterEnd = false
  ): Promise<boolean> {
    const { isCurrent, canShow } = this.watchChat();
    if (!responseUserProfile) {
      responseUserProfile = this.persistedHumanAgentState().responseUserProfile;
    }
    await addHumanAgentStatusMessage(
      agentMessageType,
      responseUserProfile,
      fireEvents,
      this.isSuspended(),
      this.serviceManager,
      undefined,
      showAfterEnd ? canShow : isCurrent
    );
    return isCurrent();
  }

  /**
   * Returns the persisted agent state from the store.
   */
  persistedHumanAgentState() {
    return this.serviceManager.store.getState().persistedToBrowserStorage
      .humanAgentState;
  }

  /**
   * Indicates if the conversation with the agent is suspended.
   */
  isSuspended() {
    return this.serviceManager.store.getState().persistedToBrowserStorage
      .humanAgentState.isSuspended;
  }
}

/**
 * This class implements the callback that is passed to the service desk that it can use to send us information that
 * it produced by the service desk.
 */
class ServiceDeskCallbackImpl<
  TPersistedStateType,
> implements ServiceDeskCallback<TPersistedStateType> {
  /**
   * The service manager to use to access services.
   */
  private serviceManager: ServiceManager;

  /**
   * A back reference to the service that created this callback.
   */
  private service: HumanAgentServiceImpl;

  constructor(serviceManager: ServiceManager, service: HumanAgentServiceImpl) {
    this.serviceManager = serviceManager;
    this.service = service;
  }
  /** True once the chat shut down; the desk's calls then do nothing. */
  private get isDisconnected() {
    return this.serviceManager.isShutdown;
  }

  /** Reads a message to screen readers in the attached view, if one is attached. */
  private announceInView(messageID: string) {
    this.serviceManager.view?.current?.humanAgent.announce?.({ messageID });
  }

  /**
   * Updates Carbon AI Chat with the capabilities supported by the service desk. Some of these capabilities may support
   * being changed dynamically and can be updated at any time.
   *
   * @param capabilities The set of capabilities to update. Only properties that need to be changed need to be included.
   */
  updateCapabilities(capabilities: Partial<ServiceDeskCapabilities>): void {
    if (this.isDisconnected) {
      return;
    }
    this.serviceManager.store.dispatch(
      updateCapabilities(cloneDeep(capabilities))
    );
  }

  /**
   * Sends updated availability information to the chat widget for a user who is waiting to be connected to an
   * agent. This may be called at any point while waiting for the connection to provide newer information.
   *
   * @param availability The availability information to display to the user.
   */
  async updateAgentAvailability(availability: AgentAvailability) {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }
    this.serviceManager.store.dispatch(setAgentAvailability(availability));
  }

  /**
   * Informs the chat widget that the agent has read all the messages that have been sent to the service desk.
   */
  async agentJoined(profile: ResponseUserProfile) {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }

    this.service.cancelHumanAgentJoinedTimer();

    // Update the store with the current agent's profile information.
    this.serviceManager.store.dispatch(setHumanAgentJoined(cloneDeep(profile)));

    // Then generate a message we can display in the UI to indicate that the agent has joined.
    const isCurrent = await this.service.addHumanAgentLocalMessage(
      HUMAN_AGENT_JOINED,
      profile
    );

    if (isCurrent && this.service.showLeaveWarning) {
      await this.service.addHumanAgentLocalMessage(RELOAD_WARNING, null, false);
      this.service.showLeaveWarning = false;
    }
  }

  /**
   * Informs the chat widget that the agent has read all the messages that have been sent to the service desk.
   *
   * This functionality is not yet implemented.
   */
  async agentReadMessages() {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }
    debugLog('[ServiceDeskCallbackImpl] agentReadMessages');
  }

  /**
   * Tells the chat widget if an agent has started or stopped typing.
   *
   * @param isTyping If true, indicates that the agent is typing. False indicates the agent has stopped typing.
   */
  async agentTyping(isTyping: boolean) {
    if (this.isDisconnected) {
      return;
    }
    if (
      this.persistedHumanAgentState().isConnected &&
      isTyping !== this.service.isHumanAgentTyping
    ) {
      this.serviceManager.store.dispatch(agentUpdateIsTyping(isTyping));
      this.service.isHumanAgentTyping = isTyping;
    }
  }

  /**
   * Sends a message to the chat widget from an agent.
   *
   * Note: The text response type from the standard Watson API is supported in addition to the Carbon AI Chat specific
   * {@link MessageResponseTypes.INLINE_ERROR} response type.
   *
   * @param message The message to display to the user. Note, the ability to pass a string for the message was added in
   * Carbon AI Chat 6.7.0. Earlier versions of Carbon AI Chat will not work if you pass just a string.
   * @param agentID The ID of the agent who is sending the message. If this is not provided, then the ID of the last
   * agent who joined the conversation will be used.
   */
  async sendMessageToUser(message: MessageResponse | string, agentID?: string) {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted || !message) {
      // The chat is no longer running or no message was actually provided.
      return;
    }

    const messageResponse =
      typeof message === 'string'
        ? createMessageResponseForText(message)
        : message;
    addDefaultsToMessage(messageResponse);
    if (messageResponse.output?.generic?.length) {
      messageResponse.output.generic.forEach((messageItem) => {
        if (!messageItem.agent_message_type) {
          messageItem.agent_message_type =
            HumanAgentMessageType.FROM_HUMAN_AGENT;
        }
      });
    }

    const { serviceManager } = this;

    // If no agent ID is provided, just use the current one.
    let responseUserProfile: ResponseUserProfile;
    if (agentID === undefined) {
      responseUserProfile = this.persistedHumanAgentState().responseUserProfile;
    } else {
      responseUserProfile =
        this.persistedHumanAgentState().responseUserProfiles[agentID];
      if (!responseUserProfile) {
        // If we don't have a profile for the agent who sent this message, we need to use the profile for the current
        // agent (if there is one).
        responseUserProfile =
          this.persistedHumanAgentState().responseUserProfile;
        if (responseUserProfile) {
          consoleError(
            `Got agent ID ${agentID} but no agent with that ID joined the conversation. Using the current agent instead.`
          );
        }
      }
    }

    responseUserProfile = cloneDeep(responseUserProfile);

    // Handlers can edit the message and the profile before the message shows, except the message's ID.
    const { id } = messageResponse;
    const { canShow } = this.service.watchChat();
    const preReceiveEvent: BusEventHumanAgentPreReceive = {
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      data: messageResponse,
      responseUserProfile,
    };
    const outcome = await serviceManager.eventBus.gate(
      preReceiveEvent,
      serviceManager.instance,
      canShow
    );
    if (outcome.kind === 'failed') {
      throw outcome.error;
    }
    if (outcome.kind === 'canceled') {
      // A handler canceled it, or the conversation it belongs to is over.
      return;
    }
    keepMessageID(messageResponse, id, BusEventType.HUMAN_AGENT_PRE_RECEIVE);

    messageResponse.message_options = messageResponse.message_options || {};
    messageResponse.message_options.response_user_profile =
      preReceiveEvent.responseUserProfile;

    const localMessages = messageResponse.output.generic.map((item: any) => {
      return outputItemToLocalItem(item, messageResponse);
    });
    const received = frozenCopy(messageResponse);
    await addMessages(
      [toPair(localMessages, messageResponse)],
      !this.service.isSuspended(),
      this.serviceManager
    );

    serviceManager.eventBus.notify(
      {
        type: BusEventType.HUMAN_AGENT_RECEIVE,
        data: received,
        responseUserProfile: received.message_options.response_user_profile,
      },
      serviceManager.instance
    );
  }

  /**
   * Informs the chat widget that a transfer to another agent is in progress. The agent profile information is
   * optional if the service desk doesn't have the information available. This message simply tells the chat widget
   * that the transfer has started. The service desk should inform the widget when the transfer is complete by
   * sending a {@link agentJoined} message later.
   */
  async beginTransferToAnotherAgent(profile?: ResponseUserProfile) {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }

    if (profile) {
      // Update the store with the current agent's profile information.
      this.serviceManager.store.dispatch(
        setHumanAgentJoined(cloneDeep(profile))
      );
    }

    await this.service.addHumanAgentLocalMessage(
      TRANSFER_TO_HUMAN_AGENT,
      profile
    );
  }

  /**
   * Informs the chat widget that the current agent has left the conversation.
   */
  async agentLeftChat(): Promise<void> {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }

    // The desk often ends the chat right after this, and the note still belongs before the "ended" one.
    const isCurrent = await this.service.addHumanAgentLocalMessage(
      HUMAN_AGENT_LEFT_CHAT,
      undefined,
      true,
      true
    );
    if (!isCurrent) {
      return;
    }

    this.service.isHumanAgentTyping = false;
    this.serviceManager.store.dispatch(setHumanAgentLeftChat());
  }

  /**
   * Informs the chat widget that the agent has closed the conversation.
   */
  async agentEndedChat(): Promise<void> {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }

    await this.service.endChatByAgent();
  }

  /**
   * Sets the state of the given error type.
   *
   * @param errorInfo Details for the error whose state is being set.
   */
  async setErrorStatus(errorInfo: ServiceDeskErrorInfo) {
    if (this.isDisconnected) {
      return;
    }
    if (!this.service.chatStarted) {
      // The chat is no longer running.
      return;
    }

    const { type, logInfo } = errorInfo;
    const { store } = this.serviceManager;
    const { isConnecting } = store.getState().humanAgentState;

    if (logInfo) {
      consoleError(
        `An error occurred in the service desk (type=${type})`,
        logInfo
      );
    }

    // If the service desk reports a disconnected error while we're in the middle of connecting, then handle it as a
    // connecting error instead. This avoids us sending the user a message when we never actually connected.
    if (
      isConnecting &&
      errorInfo.type === ErrorType.DISCONNECTED &&
      errorInfo.isDisconnected
    ) {
      errorInfo = { type: ErrorType.CONNECTING };
    }

    switch (errorInfo.type) {
      case ErrorType.DISCONNECTED: {
        if (errorInfo.isDisconnected) {
          // The service desk has become disconnected so show an error and don't allow the user to send messages.
          this.service.showingDisconnectedError = true;
          const isCurrent = await this.service.addHumanAgentLocalMessage(
            DISCONNECTED,
            null,
            true
          );
          if (isCurrent) {
            store.dispatch(
              actions.updateInputState({ isReadonly: true }, true)
            );
          }
        } else if (this.service.showingDisconnectedError) {
          // The service desk says it's no longer disconnected but double check that we previously thought we were
          // disconnected.
          this.service.showingDisconnectedError = false;
          const isCurrent = await this.service.addHumanAgentLocalMessage(
            RECONNECTED,
            null,
            true
          );
          if (isCurrent) {
            store.dispatch(
              actions.updateInputState({ isReadonly: false }, true)
            );
          }
        }
        break;
      }
      case ErrorType.CONNECTING: {
        await this.service.endFailedConnection(errorInfo.messageToUser);
        break;
      }
      case ErrorType.USER_MESSAGE: {
        // The desk gets the item ID in sendMessageToAgent but may name the message's own ID instead.
        const { messageID } = errorInfo;
        const { allMessagesByID, allMessageItemsByID } = store.getState();
        const fullMessageID = allMessagesByID[messageID]
          ? messageID
          : (allMessageItemsByID[messageID]?.fullMessageID ?? messageID);
        this.service.setMessageErrorState(
          fullMessageID,
          MessageErrorState.FAILED
        );
        break;
      }
      default: {
        break;
      }
    }
  }

  /**
   * Updates the status of a file upload. The upload may either be successful or an error may have occurred. The
   * location of a file upload may be in one of two places. The first occurs when the user has selected a file to be
   * uploaded but has not yet sent the file. In this case, the file appears inside the Carbon AI Chat input area. If an
   * error is indicated on the file, the error message will be displayed along with the file and the user must
   * remove the file from the input area before a message can be sent.
   *
   * The second occurs after the user has sent the file and the service desk has begun to upload the file. In this
   * case, the file no longer appears in the input area but appears as a sent message in the message list. If an
   * error occurs during this time, an icon will appear next to the message to indicate an error occurred and an
   * error message will be added to the message list.
   *
   * @param fileID The ID of the file upload to update.
   * @param isError Indicates that the upload has an error or failed to upload.
   * @param errorMessage An error message to display along with a file in error.
   */
  async setFileUploadStatus(
    fileID: string,
    isError?: boolean,
    errorMessage?: string
  ): Promise<void> {
    if (this.isDisconnected) {
      return;
    }
    const { store } = this.serviceManager;

    // First we need to determine if the file upload has been sent or not. A message will exist in the store if so;
    // otherwise the file upload only exists in the input area.
    const uploadMessage = store.getState().allMessagesByID[fileID];
    if (uploadMessage) {
      // Update the value in the redux store.
      const partialMessage: DeepPartial<MessageResponse> = {
        history: { file_upload_status: FileStatusValue.COMPLETE },
      };
      if (isError) {
        store.dispatch(
          actions.setMessageResponseHistoryProperty(
            fileID,
            'file_upload_status',
            FileStatusValue.COMPLETE
          )
        );
        store.dispatch(
          actions.setMessageResponseHistoryProperty(
            fileID,
            'error_state',
            MessageErrorState.FAILED
          )
        );
        partialMessage.history.error_state = MessageErrorState.FAILED;

        // Announce the failure for screen-reader users — the inline error message
        // below is rendered but not announced on its own (the status icon
        // deliberately carries no aria-label to avoid the message live region
        // double-reading), mirroring the success announcement above.
        this.announceInView('fileSharing_uploadFailed');

        if (errorMessage) {
          // Generate an inline error message to show the error to the user.
          const { originalMessage, localMessage } =
            createLocalMessageForInlineError(errorMessage);
          localMessage.item.agent_message_type =
            HumanAgentMessageType.INLINE_ERROR;
          await addMessages(
            [toPair([localMessage], originalMessage)],
            !this.service.isSuspended(),
            this.serviceManager
          );
        }
      } else {
        // If the upload was completed successfully, we display a temporary "success" status. This will display a
        // checkmark temporarily before fading out. Session history will store "complete" as the status.
        store.dispatch(
          actions.setMessageResponseHistoryProperty(
            fileID,
            'file_upload_status',
            FileStatusValue.SUCCESS
          )
        );
        this.announceInView('fileSharing_ariaAnnounceSuccess');
      }
    } else if (isError) {
      // Update the input area.
      store.dispatch(actions.fileUploadInputError(fileID, errorMessage, true));
    }

    this.service.uploadingFiles.delete(fileID);
    this.serviceManager.store.dispatch(
      updateFilesUploadInProgress(this.service.uploadingFiles.size > 0)
    );
  }

  /**
   * Requests that the user share their screen with the agent. This opens a panel where the user must
   * respond before continuing the conversation. This method returns a Promise that resolves when the user has
   * responded to the request or the request times out.
   *
   * @returns Returns a Promise that will resolve with the state the of the request. This Promise will reject if no
   * chat with an agent is currently running.
   */
  async screenShareRequest() {
    if (this.isDisconnected) {
      return ScreenShareState.CANCELLED;
    }
    if (!this.persistedHumanAgentState().isConnected) {
      return Promise.reject(
        new Error('Cannot request screen sharing if no chat is in progress.')
      );
    }

    // Held here: shutdown can answer and clear the request during the await.
    let request = this.service.screenShareRequestPromise;
    if (!request) {
      request = resolvablePromise();
      this.service.screenShareRequestPromise = request;
      // A mounted chat always asks with its modal, as before the hook existed. With no
      // view, the hook answers, or the chat declines. A second request while this one
      // waits gets the same answer.
      const hasView = Boolean(this.serviceManager.view?.current);
      // `PublicConfig` leaves the hook out; it's SDK config.
      const sdkServiceDesk = this.serviceManager.store.getState().config.public
        .serviceDesk as ChatSDKServiceDeskConfig | undefined;
      const onScreenShareRequest = hasView
        ? undefined
        : sdkServiceDesk?.onScreenShareRequest;
      if (!onScreenShareRequest && hasView) {
        this.serviceManager.store.dispatch(setShowScreenShareRequest(true));
      }

      await this.service.addHumanAgentLocalMessage(SHARING_REQUESTED);

      // The desk or shutdown can end the request during the await.
      if (this.service.screenShareRequestPromise === request) {
        if (onScreenShareRequest) {
          // The desk already has its answer if adding the note fails.
          this.service
            .askHostForScreenShare(onScreenShareRequest, request)
            .catch((error) =>
              consoleError('Failed to answer a screen-share request.', error)
            );
        } else if (!hasView) {
          await this.service.screenShareUpdateRequestState(
            ScreenShareState.DECLINED
          );
        }
      }
    }

    return request;
  }

  /**
   * Informs Carbon AI Chat that a screen sharing session has ended or been cancelled. This may occur while waiting for a
   * screen sharing request to be accepted or while screen sharing is in progress.
   */
  async screenShareEnded() {
    if (this.isDisconnected) {
      return;
    }
    const wasScreenSharing =
      this.serviceManager.store.getState().humanAgentState.isScreenSharing;
    const requestPending = this.service.screenShareRequestPromise;
    this.service.closeScreenShareRequestPanel(ScreenShareState.CANCELLED);
    if (wasScreenSharing) {
      this.serviceManager.store.dispatch(setIsScreenSharing(false));
      await this.service.addHumanAgentLocalMessage(SHARING_ENDED);
    } else if (requestPending) {
      await this.service.addHumanAgentLocalMessage(SHARING_CANCELLED);
    }
  }

  /**
   * Returns the persisted agent state from the store.
   */
  persistedHumanAgentState() {
    return this.serviceManager.store.getState().persistedToBrowserStorage
      .humanAgentState;
  }

  /**
   * Returns the persisted service desk state from the store. This is the current state as updated by
   * {@link updatePersistedState}. The object returned here is frozen and may not be modified.
   */
  persistedState(): TPersistedStateType {
    return this.serviceManager.store.getState().persistedToBrowserStorage
      .humanAgentState.serviceDeskState as TPersistedStateType;
  }

  /**
   * Allows the service desk to store state that may be retrieved when Carbon AI Chat is reloaded on a page. This information
   * is stored in browser session storage which has a total limit of 5MB per origin so the storage should be used
   * sparingly. Also, the value provided here must be JSON serializable.
   *
   * When Carbon AI Chat is reloaded, the data provided here will be returned to the service desk via the
   * ServiceDeskFactoryParameters.persistedState property.
   *
   * @param state The state to update.
   * @param mergeWithCurrent Indicates if the new state should be merged into the existing state. If false, then the
   * existing state will be fully replaced with the new state. Merging with existing state expects the state to be
   * an object.
   */
  updatePersistedState(
    state: DeepPartial<TPersistedStateType>,
    mergeWithCurrent = true
  ): void {
    if (this.isDisconnected) {
      return;
    }
    const { store } = this.serviceManager;
    let newState;
    if (mergeWithCurrent) {
      newState = merge(
        {},
        store.getState().persistedToBrowserStorage.humanAgentState
          .serviceDeskState,
        state
      );
    } else {
      newState = cloneDeep(state);
    }
    store.dispatch(setPersistedServiceDeskState(deepFreeze(newState)));
  }
}

/** The host's `serviceDesk.onScreenShareRequest`. */
type ScreenShareRequestHook = NonNullable<
  ChatSDKServiceDeskConfig['onScreenShareRequest']
>;

/** The answers a host's `onScreenShareRequest` may give. */
function isScreenShareAnswer(value: unknown): value is ScreenShareState {
  return (
    value === ScreenShareState.ACCEPTED ||
    value === ScreenShareState.DECLINED ||
    value === ScreenShareState.CANCELLED
  );
}

/**
 * The `pre:startChat` event for a start. Its `message` is a frozen copy, since handlers may only read it. A `payload`
 * from `startConversation` seeds `preStartChatPayload`; without one the event has no such key, as before.
 */
function createPreStartChatEvent(
  originalMessage: Message,
  options?: Pick<StartConversationOptions, 'payload'>
): BusEventHumanAgentPreStartChat {
  return {
    type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
    message: frozenCopy(originalMessage as MessageResponse),
    ...(options && 'payload' in options
      ? { preStartChatPayload: options.payload }
      : {}),
  };
}

/**
 * Returns a new instance of the service implementation.
 */
function createHumanAgentService(
  serviceManager: ServiceManager
): HumanAgentService {
  return new HumanAgentServiceImpl(serviceManager);
}
assertType<CreateHumanAgentServiceFunction>(createHumanAgentService);

/**
 * Performs some minimal validation of the provided custom service desk to make sure it meets the minimum
 * requirements. This simply checks that the service desk has the required properties and that those properties are
 * functions. If there are any errors, they are logged to the console.
 */
function validateCustomServiceDesk(serviceDesk: ServiceDesk) {
  if (!serviceDesk) {
    consoleError(
      'The custom service desk does not appear to be valid. No service desk was provided.',
      serviceDesk
    );
  } else if (typeof serviceDesk !== 'object') {
    consoleError(
      `The custom service desk does not appear to be valid. The type should be "object" but is "${typeof serviceDesk}"`,
      serviceDesk
    );
  } else {
    const propertyNames: (keyof ServiceDesk)[] = [
      'startChat',
      'endChat',
      'sendMessageToAgent',
    ];
    propertyNames.forEach((propertyName) => {
      const value = serviceDesk[propertyName];
      if (typeof value !== 'function') {
        consoleError(
          `The custom service desk does not appear to be valid. The type of property "${propertyName}"should be "function" but is "${typeof value}"`,
          value,
          serviceDesk
        );
      }
    });

    const name = serviceDesk.getName?.();

    if (!name) {
      throw Error('The custom service desk does not have a name.');
    }

    if (name && (typeof name !== 'string' || name.length > 40)) {
      throw new Error(`The custom service desk name "${name}" is not valid.`);
    }
  }
}

export default createHumanAgentService;
