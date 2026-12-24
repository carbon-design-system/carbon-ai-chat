/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LoadedHistory } from '../schema/historyToMessages';
import actions from '../store/actions';
import { ConversationState } from '../../types/state/ConversationState';
import { createWelcomeRequest } from '../utils/messageUtils';
import { consoleError, consoleWarn, debugLog } from '../utils/miscUtils';
import {
  BusEventPreReset,
  BusEventType,
  MessageSendSource,
} from '../../types/events/eventBusTypes';
import { SendOptions } from '../../types/instance/ChatInstance';
import { MessageRequest } from '../../types/messaging/Messages';
import { OnErrorType } from '../../types/config/ErrorConfig';
import type { ServiceManager } from './ServiceManager';

/**
 * Options for restarting a conversation.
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
   * Indicates if the "pre:restartConversation" and "restartConversation" events should be fired.
   * This defaults to true.
   */
  fireEvents?: boolean;
}

/** A history load that failed, with the value it rejected with. */
interface HydrationFailure {
  error: unknown;
}

class HydrationService {
  private serviceManager: ServiceManager;

  /**
   * This Promise is used when hydrating the Carbon AI Chat. If this Promise is defined, then it
   * means that a hydration process has begun and any additional attempts to hydrate can wait for it
   * to resolve.
   */
  hydrationPromise: Promise<void>;

  /**
   * Indicates if we are currently hydrating (the Promise above is unresolved).
   */
  private hydrating = false;

  /**
   * Indicates if a hydration is running. This turns false once the hydration settles, before `chat:ready` fires.
   */
  get isHydrating() {
    return this.hydrating;
  }

  /**
   * Indicates if a restart is currently in progress.
   */
  private restarting = false;

  /**
   * Records the first history-load attempt so a restart cannot load the old conversation again.
   */
  private alreadyHydrated = false;

  /**
   * True for a chat `createChatSDK` started on its own: it has no window to
   * wait for, so a restart loads the welcome message at once. The prebuilt chat
   * waits for its main window to open. History loads once per chat either way.
   */
  loadsWithoutView = false;

  /** Why the current hydration failed, if it did. */
  private hydrationFailure: HydrationFailure | undefined;

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /**
   * Fetch welcome node and (if applicable) history store.
   *
   * @param alternateWelcomeRequest Indicates if a different message should be used as a message
   * requesting the welcome node. This message behaves a little differently from the welcome node in
   * that it's assumed that this message is actively needed. It will bypass the home screen if it is
   * enabled and it was always append this message to the end of any session history that is
   * retrieved.
   * @param alternateOptions The send to send along with the alternate welcome request.
   * @param skipWelcome Sends no welcome request if this call starts the load. An agent
   * conversation started from code takes the welcome's place, as a saved one does.
   * @returns The failure, if loading failed. It was already reported through `onError`;
   * `createChatSDK` also rejects with it.
   */
  async hydrateChat(
    alternateWelcomeRequest?: MessageRequest,
    alternateOptions?: SendOptions,
    skipWelcome = false
  ): Promise<HydrationFailure | undefined> {
    // Make sure we only fire this event once after the thread that actually does the hydration is finished.
    let fireReady = false;
    try {
      if (!this.hydrationPromise) {
        this.hydrating = true;
        const generation =
          this.serviceManager.messageCoordinator.hydrationStarted();
        this.serviceManager.messageCoordinator.changeHydrationCounter(1);
        this.hydrationPromise = this.doHydrateChat(
          alternateWelcomeRequest,
          alternateOptions,
          generation,
          skipWelcome
        )
          .catch((error) => {
            this.hydrationFailure = { error };
            this.serviceManager.actions.conversationErrorOccurred(
              {
                errorType: OnErrorType.HYDRATION,
                message: 'An error occurred hydrating the conversation',
                otherData: error,
              },
              generation
            );
          })
          .finally(() => {
            if (this.serviceManager.messageCoordinator.isCurrent(generation)) {
              this.serviceManager.messageCoordinator.markChatHydrated();
            }
            this.serviceManager.messageCoordinator.changeHydrationCounter(-1);
            this.serviceManager.messageCoordinator.hydrationFinished(
              generation
            );
          });
        fireReady = true;
      }

      await this.hydrationPromise;
    } finally {
      this.hydrating = false;
    }

    const failure = this.hydrationFailure;
    if (fireReady) {
      this.serviceManager.eventBus.notify(
        { type: BusEventType.CHAT_READY },
        this.serviceManager.instance
      );
    }
    return failure;
  }

  /**
   * Fetch welcome node and (if applicable) history.
   *
   * @param alternateWelcomeRequest Indicates if a different message should be used as a message
   * requesting the welcome node. This message behaves a little differently from the welcome node in
   * that it's assumed that this message is actively needed. It will bypass the home screen if it is
   * enabled and it was always append this message to the end of any session history that is
   * retrieved.
   * @param alternateOptions The options to send along with the alternate welcome request.
   */
  private async doHydrateChat(
    alternateWelcomeRequest?: MessageRequest,
    alternateOptions?: SendOptions,
    generation = this.serviceManager.messageCoordinator.currentGeneration,
    skipWelcome = false
  ) {
    debugLog(
      'Hydrating Carbon AI Chat',
      alternateWelcomeRequest,
      alternateOptions
    );

    const { serviceManager } = this;
    const history = await this.loadInitialHistory(generation);
    if (!serviceManager.messageCoordinator.isCurrent(generation)) {
      return;
    }

    const { config } = serviceManager.store.getState();

    if (!history) {
      await this.applyEmptyHistory(alternateWelcomeRequest, skipWelcome);
    } else {
      await this.applyLoadedHistory(history);
    }

    // Note, we're not waiting for the human agent service to handle the hydration. It may start an asynchronous
    // process to reconnect the user to an agent but that is considered separate from the main hydration.
    const allowReconnect = config.public.serviceDesk.allowReconnect ?? true;
    this.serviceManager?.humanAgentService
      ?.handleHydration(allowReconnect, Boolean(history))
      .catch((error) =>
        consoleError('Resuming the agent chat after a load failed.', error)
      );
  }

  private async loadInitialHistory(generation: number): Promise<LoadedHistory> {
    const { serviceManager } = this;
    let history: LoadedHistory = null;
    if (!this.alreadyHydrated) {
      this.alreadyHydrated = true;
      history = await serviceManager.historyService.loadHistory();
    }
    if (!serviceManager.messageCoordinator.isCurrent(generation)) {
      return history;
    }

    const humanAgentService = serviceManager.humanAgentService;
    if (!humanAgentService || humanAgentService.hasInitialized) {
      debugLog('No service desk integrations present');
      return history;
    }

    debugLog('Initializing the human agent service');
    await humanAgentService.initialize();
    return history;
  }

  private async applyEmptyHistory(
    alternateWelcomeRequest?: MessageRequest,
    skipWelcome = false
  ): Promise<void> {
    if (alternateWelcomeRequest) {
      return;
    }

    const { serviceManager } = this;
    const state = serviceManager.store.getState();
    if (state.config.public.homescreen?.isOn) {
      serviceManager.messageCoordinator.openHomeScreen();
      return;
    }
    if (
      skipWelcome ||
      state.config.public.messaging?.skipWelcome ||
      this.shouldSkipWelcomeForAgentSession(state)
    ) {
      return;
    }

    const welcomeRequest = createWelcomeRequest();
    try {
      await serviceManager.actions.send(
        welcomeRequest,
        MessageSendSource.WELCOME_REQUEST,
        { silent: true },
        true
      );
    } catch (error) {
      if (
        !serviceManager.messageCoordinator.hasFailureForRequest(
          welcomeRequest.id
        )
      ) {
        throw error;
      }
    }
  }

  private applyLoadedHistory(history: LoadedHistory): Promise<void> {
    return this.serviceManager.messageCoordinator.applyLoadedHistory(history);
  }
  /**
   * Restarts the conversation with the assistant. This does not make any changes to a conversation
   * with a human agent. This will clear all the current assistant messages from the main assistant
   * view and cancel any outstanding messages. Lastly, this will clear the current assistant session
   * which will force a new session to start on the next message.
   */
  async restartConversation(options: RestartConversationOptions = {}) {
    const {
      skipHydration = false,
      endHumanAgentConversation = true,
      fireEvents = true,
    } = options;

    debugLog('Restarting conversation');

    if (this.restarting) {
      consoleWarn(
        'You cannot restart a conversation while a previous restart is still pending.'
      );
      return;
    }

    this.restarting = true;
    // A pre-restart handler can release an awaited upsert, so invalidate it first.
    // A canceled restart doesn't bring those upserts back.
    this.serviceManager.messageCoordinator.invalidatePendingUpserts();
    let canceled = false;

    try {
      const { serviceManager } = this;
      const { store } = serviceManager;
      const state = store.getState();

      // The last point a handler can stop the restart. Once it accepts, the restart runs to the end.
      if (fireEvents) {
        const preRestartEvent: BusEventPreReset = {
          type: BusEventType.PRE_RESTART_CONVERSATION,
        };
        const outcome = await serviceManager.eventBus.gate(
          preRestartEvent,
          serviceManager.instance
        );
        if (outcome.kind !== 'accepted') {
          canceled = true;
          if (outcome.kind === 'failed') {
            throw outcome.error;
          }
          debugLog(
            'The restart was canceled by a pre:restartConversation event.'
          );
          return;
        }
      }

      const restartGeneration =
        serviceManager.messageCoordinator.beginRestart(skipHydration);
      this.serviceManager.streamAnnouncerService.clearAll();

      this.resetLoadingCounterUnlessOff(state);

      if (this.hydrating) {
        await this.hydrationPromise;
      }

      // If we're connected to an agent, we need to end the agent chat. No handler can stop that end. A clear keeps the
      // agent chat, but both stop a start still in its pre:startChat handlers, which belongs to the old conversation.
      const shouldEndAgentChat = this.isAgentChatLive()
        ? endHumanAgentConversation
        : serviceManager.humanAgentService?.chatStarted;
      if (shouldEndAgentChat) {
        await serviceManager.humanAgentService.endChatForRestart();
      }

      await this.serviceManager.messageCoordinator.cancelAllMessageRequests();
      this.serviceManager.inputActionsService.cancelPendingUploads();

      // Hide the stop streaming button since we've canceled all streams. Unconditional
      // on purpose — everything was just canceled, so there is no other stream to keep
      // it visible for.
      serviceManager.messageCoordinator.resetStopButton();

      // A clear closes the view's panels too, though it fires no restart events.
      await serviceManager.view.current?.instance.closePanelsForReset?.();

      serviceManager.messageCoordinator.resetConversationStore();
      if (!skipHydration) {
        // Clear this promise in case the restart event below triggers another hydration.
        this.hydrationPromise = null;
        this.hydrationFailure = undefined;
      }

      if (fireEvents) {
        serviceManager.eventBus.notify(
          { type: BusEventType.RESTART_CONVERSATION },
          serviceManager.instance
        );
      }

      if (this.hydrating) {
        await this.hydrationPromise;
      }

      if (this.prepareRehydration(skipHydration)) {
        await serviceManager.actions.hydrateChat();
      } else {
        serviceManager.messageCoordinator.hydrationFinished(restartGeneration);
      }
    } finally {
      this.restarting = false;
      // Clear isRestarting flag to allow new messages and chunks to be processed.
      // A canceled restart never set it, and the dispatch would notify subscribers.
      if (!canceled) {
        this.serviceManager.messageCoordinator.setRestartInProgress(false);
      }
    }
  }

  /**
   * Readies a restarted chat to load again, or marks it loaded when it skips loading.
   * Returns true when it should load now.
   */
  private prepareRehydration(skipHydration: boolean) {
    if (!skipHydration && !this.serviceManager.store.getState().isHydrated) {
      // Trigger re-hydration.
      this.hydrationPromise = null;
      this.hydrationFailure = undefined;
      return this.shouldHydrateAfterRestart();
    }
    // A chat that never started hydrating leaves it to its first open.
    if (this.alreadyHydrated) {
      this.serviceManager.messageCoordinator.markChatHydrated();
    }
    return false;
  }

  /** Resets the message loading counter, unless the host turned the indicator off. */
  private resetLoadingCounterUnlessOff(state: ConversationState) {
    if (
      state.config.public.messaging.messageLoadingIndicatorTimeoutSecs !== 0
    ) {
      this.serviceManager.messageCoordinator.resetMessageLoadingCounter();
    }
  }

  /** True while an agent chat is connected or connecting. */
  private isAgentChatLive() {
    const currentState = this.serviceManager.store.getState();
    const { isConnecting } = currentState.humanAgentState;
    const { isConnected } =
      currentState.persistedToBrowserStorage.humanAgentState;
    return isConnected || isConnecting;
  }

  /** True while the attached view's main window is open. False with no view. */
  /** An SDK chat loads at once; the prebuilt chat waits for its window. */
  private shouldHydrateAfterRestart() {
    return this.loadsWithoutView || this.isMainWindowOpen();
  }

  private isMainWindowOpen() {
    return Boolean(
      this.serviceManager.view?.current?.instance.isMainWindowOpen?.()
    );
  }

  /**
   * Remove any record of the current session from the browser's SessionStorage.
   *
   * @param keepOpenState We can optionally just keep around if the chat is currently open or not.
   */
  async destroySession(keepOpenState: boolean) {
    const { store } = this.serviceManager;
    this.serviceManager.messageCoordinator.cancelAllMessageRequests();
    this.serviceManager.inputActionsService.cancelPendingUploads();

    this.serviceManager.messageCoordinator.clearAllIncomingWrites();

    this.serviceManager.store.dispatch(
      actions.resetPersistedState(keepOpenState)
    );

    // The store subscription saves the reset synchronously, so the record is cleared after the
    // dispatch; it's saved again at the next change. When the host owns persistence there is no
    // sessionStorage to clear, and the reset flows to its onStateChange callback like any other change.
    const { persistedState } = store.getState().config.public;
    if (!persistedState?.initialState && !persistedState?.onStateChange) {
      this.serviceManager.userSessionStorageService?.clearSession();
    }
  }

  /**
   * Determines if welcome messages should be skipped due to current or previous agent sessions.
   * This prevents welcome messages when:
   * 1. User is currently connected to an agent
   * 2. User was previously connected to an agent (even if reconnection failed)
   *
   * @param state The current application state
   * @returns true if welcome messages should be skipped, false otherwise
   */
  private shouldSkipWelcomeForAgentSession(state: ConversationState): boolean {
    const { humanAgentState } = state.persistedToBrowserStorage;

    // Skip welcome if currently connected to an agent
    if (humanAgentState.isConnected) {
      return true;
    }

    // Skip welcome if there was a previous agent session (indicated by having a responseUserProfile)
    // This handles cases where reconnection failed or isn't supported
    if (humanAgentState.responseUserProfile) {
      return true;
    }

    // Skip welcome if there's persisted service desk state, indicating a previous session
    if (humanAgentState.serviceDeskState) {
      return true;
    }

    return false;
  }
}

export { HydrationService };
