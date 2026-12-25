/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { CustomPanels, ViewState, ViewType } from './apiTypes';
import { ChatInstanceMessaging } from '../config/MessagingConfig';
import type { CatastrophicErrorPanelState } from '../state/panels/CatastrophicErrorPanelState';
import { MessageRequest } from '../messaging/Messages';
import type { ServiceManager } from '../../sdk/services/ServiceManager';
import { AutoScrollOptions } from '../utilities/HasDoAutoScroll';
import type { EventHandlers, TypeAndHandler } from './EventHandlers';
import type { PublicChatState } from './PublicChatState';
import type { ChatInstanceInput } from './ChatInstanceInput';
import type { ChatInstanceServiceDeskActions } from './ChatInstanceServiceDeskActions';
import type { WriteableElements } from './WriteableElements';
import type { ChatSDKInstance } from './ChatSDKInstance';

/**
 * The interface represents the API contract with the chat widget and contains all the public methods and properties
 * that can be used with Carbon AI Chat. It has the members of a conversation with no interface, plus the members that
 * control views, panels, input, focus, and scrolling.
 *
 * @category Instance
 */
export interface ChatInstance
  extends EventHandlers, ChatActions, ChatSDKInstance {
  /**
   * Reads and observes immutable public state snapshots for this chat instance.
   */
  readonly state: {
    /** {@inheritDoc ChatStateAccess.get} */
    get(): PublicChatState;

    /** {@inheritDoc ChatStateAccess.subscribe} */
    subscribe(listener: () => void): () => void;

    /** {@inheritDoc ChatStateAccess.select} */
    select<Selected>(
      selector: (state: PublicChatState) => Selected,
      listener: (value: Selected) => void,
      options?: {
        /** Returns `true` when two selected values are equal. */
        isEqual?: (left: Selected, right: Selected) => boolean;
      }
    ): () => void;
  };

  /**
   * Messaging actions for a chat instance.
   */
  messaging: ChatInstanceMessaging;

  /** {@inheritDoc EventHandlers.on} */
  on: (handlers: TypeAndHandler | TypeAndHandler[]) => this;

  /** {@inheritDoc EventHandlers.off} */
  off: (handlers: TypeAndHandler | TypeAndHandler[]) => this;

  /** {@inheritDoc EventHandlers.once} */
  once: (handlers: TypeAndHandler | TypeAndHandler[]) => this;

  /**
   * Returns state information of the Carbon AI Chat that could be useful.
   *
   * @example Read the current state snapshot
   * ```ts
   * const state = instance.getState();
   * console.log(state); // => the current PublicChatState
   * ```
   *
   * @deprecated Use {@link ChatInstance.state} and call `state.get()` — removed in 2.0.0.
   */
  getState: () => PublicChatState;

  /**
   * Manager for accessing and controlling custom panels.
   */
  customPanels?: CustomPanels;

  /**
   * Internal testing property that exposes the serviceManager.
   * Only available when exposeServiceManagerForTesting is set to true in PublicConfig.
   *
   * @internal
   */
  serviceManager?: ServiceManager;
}

/**
 * This is a subset of the public interface that provides methods that can be used by the user to control the widget
 * and have it perform certain actions.
 *
 * @category Instance
 */
interface ChatActions {
  /**
   * Messaging actions for a chat instance.
   */
  messaging: ChatInstanceMessaging;
  /**
   * Moves focus into the chat. The chat decides where focus belongs, such as the input or an open panel. Returns
   * true when it moved focus there, or when that place is a disabled input, which can't take focus. Returns false
   * when it found nothing to focus, such as while the main window is closed. On a phone the input never takes focus,
   * so a call that targets it moves nothing and returns false. Panels still take focus.
   * {@link PublicConfig.shouldTakeFocusIfOpensAutomatically} doesn't affect this call.
   *
   * @example Move focus into the chat
   * ```ts
   * const focused = instance.requestFocus();
   * // => true when focus moved into the chat
   * ```
   */
  requestFocus: () => boolean | void;

  /**
   * Sends the given message to the assistant. It does the same thing as
   * {@link ChatInstanceMessaging.send}, with the same events, queue, and promise: it resolves after
   * `customSendMessage` resolves, without waiting for a reply, and rejects when the send fails, times
   * out, or can't start.
   *
   * A send made while the chat loads waits until every `chat:ready` handler
   * settles. A handler that never settles holds those sends, so they never
   * reach `customSendMessage`. Sends made after `chat:ready` fires don't wait.
   *
   * @param message The message to send.
   * @param options Options for the message sent.
   *
   * @example Move a call to messaging.send
   * ```ts
   * // Before
   * await instance.send("What is the weather today?");
   * // After
   * await instance.messaging.send("What is the weather today?");
   * ```
   *
   * @deprecated Use {@link ChatInstanceMessaging.send} instead — removed in 2.0.0.
   */
  send: (
    message: MessageRequest | string,
    options?: SendOptions
  ) => Promise<void>;

  /**
   * Fire the view:pre:change and view:change events and change the view of the Carbon AI Chat. If a {@link ViewType} is
   * provided then that view will become visible and the rest will be hidden. If a {@link ViewState} is provided that
   * includes all of the views then all of the views will be changed accordingly. If a partial {@link ViewState} is
   * provided then only the views provided will be changed.
   *
   * The promise rejects if another view change is still running, for example when a view event handler calls
   * `changeView`. It also rejects with the error a view event handler throws.
   *
   * @example Open the main window
   * ```ts
   * import { ViewType } from "@carbon/ai-chat";
   *
   * await instance.changeView(ViewType.MAIN_WINDOW);
   * ```
   *
   * @example Close the main window with a partial ViewState
   * ```ts
   * await instance.changeView({ mainWindow: false });
   * ```
   */
  changeView: (newView: ViewType | Partial<ViewState>) => Promise<void>;

  /**
   * Returns the list of writable elements.
   */
  writeableElements: Partial<WriteableElements>;

  /**
   * @deprecated Configure via {@link InputConfig.isVisible}.
   */
  updateInputFieldVisibility: (isVisible: boolean) => void;

  /**
   * @deprecated Configure via {@link InputConfig.isDisabled}
   * or {@link PublicConfig.isReadonly}.
   */
  updateInputIsDisabled: (isDisabled: boolean) => void;

  /**
   * @deprecated Removed in 2.0.0, with the built-in launcher. Show the unread state on your own launcher instead, such as
   * with `show-unread-indicator` on the `cds-aichat-launcher` component.
   */
  updateAssistantUnreadIndicatorVisibility: (isVisible: boolean) => void;

  /**
   * Scrolls to the (original) message with the given ID. Since there may be multiple message items in a given
   * message, this will scroll the first message to the top of the message window.
   *
   * @param messageID The (original) message ID to scroll to.
   * @param animate Whether or not the scroll should be animated. Defaults to true.
   *
   * @example Scroll a known message to the top of the viewport
   * ```ts
   * instance.scrollToMessage("a3f1c9e0-2b7d-4e51-9c8a-1d2f3b4c5d6e");
   * ```
   */
  scrollToMessage: (messageID: string, animate?: boolean) => void;

  /**
   * Opens or closes the Catastrophic Error Panel in the chat. This also accepts a custom title and body text
   * (markdown supported) to be displayed in the Catastrophic Error Panel. The call fires no event, and the panel's
   * state isn't part of {@link ChatInstance.state}.
   *
   * Each call merges its fields into the panel's state. Omitted title, body text, and `hideRetryButton` fields retain
   * their prior values. Until you set them, the panel uses {@link PublicConfig.strings} and shows the retry button.
   * Restarting the conversation closes the panel and clears what earlier calls set.
   *
   * When the panel opens in an open chat, focus moves to its retry button, or to the body text when that button is
   * hidden. In a closed chat, focus moves there when the user opens the chat. While
   * {@link PublicConfig.shouldTakeFocusIfOpensAutomatically} is false, a panel that shows as the page loads takes no
   * focus, and a screen reader hears its text as an announcement instead.
   *
   * @param panelState The new state of the Catastrophic Error Panel, optionally including a custom title and body text.
   *
   * @example Open the panel with a custom message
   * ```ts
   * instance.updateCatastrophicErrorPanel({
   *   isOpen: true,
   *   title: "Something went wrong",
   *   bodyText: "Please try again in a moment.",
   * });
   * ```
   *
   * @example Close the panel
   * ```ts
   * instance.updateCatastrophicErrorPanel({ isOpen: false });
   * ```
   */
  updateCatastrophicErrorPanel: (
    panelState: CatastrophicErrorPanelState
  ) => void;

  /**
   * Restarts the conversation with the assistant. This does not make any changes to a conversation with a human agent.
   * This will clear all the current assistant messages from the main assistant view and cancel any outstanding
   * messages. This will also clear the current assistant session which will force a new session to start on the
   * next message.
   *
   * @deprecated Use {@link ChatInstanceMessaging.restartConversation} instead — removed in 2.0.0.
   */
  restartConversation: () => Promise<void>;

  /**
   * Re-pins the last qualifying message to the top of the viewport and recalculates the
   * scroll spacer.
   *
   * Most of the time you do NOT need to call this for a `user_defined` response, even one
   * that renders asynchronously: the chat observes each message's size and reconciles the
   * spacer automatically when in-message content (including your `user_defined` component,
   * whether standalone or nested inside a reasoning step) changes height. Call this only when
   * you want the chat to actively re-pin/reveal your content, or as a safety net when a height
   * change cannot be observed — e.g. content rendered OUTSIDE the message subtree (a portal,
   * or a `fixed`/`absolute` overlay), content injected via {@link WriteableElements}, or a
   * message that grows while it is off-screen / not the last message and therefore has no
   * active pin.
   *
   * With no options, the last qualifying message is re-pinned to the top and the spacer is
   * adjusted. To scroll to the very bottom of the message list instead, pass
   * `{ scrollToBottom: 0 }`. The spacer reconciliation pass still runs after explicit
   * top/bottom overrides so pin geometry remains accurate for subsequent updates.
   *
   * @param options Optional overrides for scroll behavior. See {@link AutoScrollOptions}.
   *
   * @example Re-pin scroll after a custom response changes height
   * ```ts
   * instance.doAutoScroll();
   * ```
   *
   * @example Scroll to the very bottom of the message list
   * ```ts
   * instance.doAutoScroll({ scrollToBottom: 0 });
   * ```
   */
  doAutoScroll: (options?: AutoScrollOptions) => void;

  /**
   * @param direction Either increases or decreases the internal counter that indicates whether the "message is loading"
   * indicator is shown. If the count is greater than zero, then the indicator is shown. Values of "increase" or "decrease" will
   * increase or decrease the value. "reset" will set the value back to 0. You may pass undefined as the first value
   * if you just wish to update the message.
   *
   * You can access the current value via {@link ChatInstance.getState}.
   *
   * @param message You can also, optionally, pass a plain text string as the second argument. It will display next to the loading indicator for
   * you to give meaningful feedback while the message is loading (or simple strings like "Thinking...", etc). The most
   * recent value will be used. So if you call it with a string value and then again with no value, the value will be
   * replaced with undefined and stop showing in the UI.
   *
   * @example Show, then clear, the message-loading indicator
   * ```ts
   * instance.updateIsMessageLoadingCounter("increase", "Thinking...");
   * // ... once your work finishes ...
   * instance.updateIsMessageLoadingCounter("decrease");
   * ```
   */
  updateIsMessageLoadingCounter: (
    direction: IncreaseOrDecrease,
    message?: string
  ) => void;

  /**
   * Either increases or decreases the internal counter that indicates whether the hydration fullscreen loading state is
   * shown. If the count is greater than zero, then the indicator is shown. Values of "increase" or "decrease" will
   * increase or decrease the value. "reset" will set the value back to 0. It leaves the message-loading counter from
   * {@link ChatInstance.updateIsMessageLoadingCounter} alone.
   *
   * You can access the current value via {@link ChatInstance.getState}.
   *
   * @example Show, then clear, the fullscreen hydration loading state
   * ```ts
   * instance.updateIsChatLoadingCounter("increase");
   * // ... once hydration finishes ...
   * instance.updateIsChatLoadingCounter("decrease");
   * ```
   */
  updateIsChatLoadingCounter: (direction: IncreaseOrDecrease) => void;

  /**
   * Actions for mutating the chat input contents.
   */
  input: ChatInstanceInput;

  /**
   * Actions that are related to a service desk integration.
   */
  serviceDesk: ChatInstanceServiceDeskActions;

  /**
   * Resets the saved session to its defaults and removes its record from the browser's sessionStorage. The chat saves
   * a new record at its next change. With {@link PublicConfig.persistedState} set, nothing touches sessionStorage:
   * the reset goes to {@link PersistedStateConfig.onStateChange} like any other change.
   *
   * It also does the following:
   * - Closes the main window to the launcher, unless `keepOpenState` is true. This fires
   *   {@link BusEventType.STATE_CHANGE}, but not {@link BusEventType.VIEW_PRE_CHANGE} or
   *   {@link BusEventType.VIEW_CHANGE}.
   * - Cancels any in-flight send with {@link CancellationReason.CONVERSATION_RESTARTED} and adds a message that says
   *   the request was canceled.
   * - Cancels each file upload still in progress: the upload's abort signal fires and its attachment leaves the input.
   *
   * The messages stay in place, and a chat that has loaded doesn't load again. Reopening it calls no
   * {@link PublicConfigMessaging.customLoadHistory}, sends no welcome, and fires no {@link BusEventType.CHAT_READY}.
   *
   * @deprecated Removed in 2.0.0. To start over with the same user, call
   * {@link ChatInstanceMessaging.restartConversation}, which keeps disclaimer acceptance and the launcher and window
   * state. For a new user, such as on logout, remount the chat with {@link LifecycleConfig.reuseInstance} on and
   * {@link LifecycleConfig.onUnmount} set to `'destroy'`. That ends a live human agent chat, clears saved session
   * state, and starts a new chat.
   *
   * @param keepOpenState Keeps the main window open or closed as it is, instead of closing it to the launcher.
   *
   * @example Clear the persisted session
   * ```ts
   * await instance.destroySession();
   * ```
   */
  destroySession: (keepOpenState?: boolean) => Promise<void>;
}

/**
 * @category Instance
 */
export type IncreaseOrDecrease = 'increase' | 'decrease' | 'reset' | undefined;

/**
 * This interface represents the options for when a MessageRequest is sent to the server with
 * {@link ChatInstanceMessaging.send}.
 *
 * @category Instance
 * @category SDK
 */
export interface SendOptions {
  /**
   * If you want to send a message to the API, but NOT have it show up in the UI, set this to true. The "pre:send"
   * and "send" events will still be fired but the message will not be added to the local message list displayed in
   * the UI. Note that the response message will still be added.
   */
  silent?: boolean;

  /**
   * @internal
   * The local ID of the item that offered the choice this request sends, such as an option list. The chat records
   * the choice for that item, so the UI can show which one the user picked.
   */
  setValueSelectedForMessageID?: string;
}

/**
 * @category Instance
 */
export type ChangeFunction = (text: string) => void;
