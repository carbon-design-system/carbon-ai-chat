/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * This file contains the type definitions for the event bus.
 */

import { DeepPartial } from '../utilities/DeepPartial';

import {
  ResponseUserProfile,
  ButtonItem,
  GenericItem,
  Message,
  MessageRequest,
  MessageResponse,
  PartialOrCompleteItemChunk,
} from '../messaging/Messages';
import { ViewState } from '../instance/apiTypes';
import { FileUpload } from '../config/ServiceDeskConfig';
import { HumanAgentsOnlineStatus } from '../config/ServiceDeskConfig';
import { PublicChatState } from '../instance/PublicChatState';
import { MessageState } from '../config/MessagingConfig';

/**
 * @category Events
 * @category SDK
 */
export enum BusEventType {
  /**
   * When a panel has been closed.
   *
   * @deprecated The chat never fires this event. Listen for {@link BusEventType.CUSTOM_PANEL_CLOSE} or
   * {@link BusEventType.WORKSPACE_CLOSE} instead. Removed in 2.0.0.
   */
  CLOSE_PANEL_BUTTON_TOGGLED = 'closePanelButton:toggled',

  /**
   * Fired before a message is received. Can take mutations to the message.
   */
  PRE_RECEIVE = 'pre:receive',

  /**
   * Fired after a message is received.
   */
  RECEIVE = 'receive',

  /**
   * Fired before a message is sent to customSendMessage. Can take mutations to the message.
   */
  PRE_SEND = 'pre:send',

  /**
   * Fired after the message is sent to customSendMessage.
   */
  SEND = 'send',

  /**
   * Fired before the view changes (e.g. when the chat window closes).
   */
  VIEW_PRE_CHANGE = 'view:pre:change',

  /**
   * Fired after the view changes (e.g. when the chat window closes).
   */
  VIEW_CHANGE = 'view:change',

  /**
   * Fired when a button response item with button_type "custom_event" is clicked.
   * Provides the originating button item and the full message payload to handlers.
   */
  MESSAGE_ITEM_CUSTOM = 'messageItemCustom',

  /**
   * Fired when a userDefined message is received.
   */
  USER_DEFINED_RESPONSE = 'userDefinedResponse',

  /**
   * Fired when a message with custom_footer_slot.is_on is received.
   */
  CUSTOM_FOOTER_SLOT = 'customFooterSlot',

  /**
   * Fired when a user message gets a custom footer slot, so you can attach your own content below it.
   */
  CUSTOM_REQUEST_FOOTER_SLOT = 'customRequestFooterSlot',

  /**
   * Fired when history begins to load.
   *
   * @deprecated Removed in 2.0.0. To edit restored messages in 2.0.0, use the `history:pre:load` event,
   * which fires before the chat adds them to the conversation.
   */
  HISTORY_BEGIN = 'history:begin',

  /**
   * Fired after history is loaded.
   *
   * @deprecated Removed in 2.0.0. In 2.0.0, listen for the `history:load` event instead, which fires after
   * the chat adds the restored messages to the conversation.
   */
  HISTORY_END = 'history:end',

  /**
   * Fired when new chat option within the chat header menu is selected.
   */
  HISTORY_PANEL_NEW_CHAT = 'history:newChat',

  /**
   * Fired when the user picks "View chats" in the mobile header menu, before the history panel opens. Only that menu
   * item fires it; `customPanels.getPanel(PanelType.HISTORY).open()` doesn't. The chat doesn't wait for handlers, so
   * a handler can't delay or stop the open.
   */
  HISTORY_PANEL_PRE_OPEN = 'historyPanel:pre:open',

  /**
   * Fired before a conversation restarts.
   */
  PRE_RESTART_CONVERSATION = 'pre:restartConversation',

  /**
   * Fired after a conversation restarts.
   */
  RESTART_CONVERSATION = 'restartConversation',

  /**
   * When the chat has finished hydrating from history or welcome node request.
   *
   * @deprecated Removed in 2.0.0. To run code once the chat first renders, use
   * {@link ChatContainerProps.onAfterRender | onAfterRender}. For restored messages, listen for
   * {@link BusEventType.HISTORY_END}, or the `history:load` event in 2.0.0. To know when loading ends, watch
   * {@link ChatState.status | status} through {@link ChatInstance.state}: it reads `loading` while the chat
   * loads history and the welcome. In 2.0.0, read the `isHistoryLoaded` state field instead.
   */
  CHAT_READY = 'chat:ready',

  /**
   * Fired as the default custom panel starts to draw open. It fires after `open()` resolves, when
   * `customPanels.default.isOpen` already reads `true`, so a handler can't run before the change.
   *
   * It also fires when a panel that covered the custom panel, such as the error panel, closes and the
   * custom panel shows again, with no `open()` call. In 2.0.0, covering or uncovering the custom
   * panel fires none of the `customPanel` events.
   */
  CUSTOM_PANEL_PRE_OPEN = 'customPanel:pre:open',

  /**
   * Fired after a custom panel opens.
   *
   * It also fires when a panel that covered the custom panel, such as the error panel, closes and the
   * custom panel shows again. In 2.0.0, covering or uncovering the custom panel fires none of the
   * `customPanel` events.
   */
  CUSTOM_PANEL_OPEN = 'customPanel:open',

  /**
   * Fired as the default custom panel starts to draw closed. After a `close()` call, it fires once
   * `close()` resolves, when `customPanels.default.isOpen` already reads `false`, so a handler can't run
   * before the change.
   *
   * It also fires when another panel, such as the error panel, opens over the custom panel. Then
   * `customPanels.default.isOpen` stays `true`, because the panel is only covered. In 2.0.0, covering or
   * uncovering the custom panel fires none of the `customPanel` events.
   */
  CUSTOM_PANEL_PRE_CLOSE = 'customPanel:pre:close',

  /**
   * Fired after a custom panel closes.
   *
   * It also fires when another panel, such as the error panel, opens over the custom panel. Then
   * `customPanels.default.isOpen` stays `true`, because the panel is only covered. In 2.0.0, covering or
   * uncovering the custom panel fires none of the `customPanel` events.
   */
  CUSTOM_PANEL_CLOSE = 'customPanel:close',

  /**
   * Fired before a workspace opens.
   */
  WORKSPACE_PRE_OPEN = 'workspace:pre:open',

  /**
   * Fired after a workspace opens.
   */
  WORKSPACE_OPEN = 'workspace:open',

  /**
   * Fired before an open workspace closes through its panel API. Closing a workspace that's already closed fires
   * nothing. `restartConversation` and `clearConversation` reset an open workspace without firing its close events
   * or calling its close handlers.
   */
  WORKSPACE_PRE_CLOSE = 'workspace:pre:close',

  /**
   * Fired after an open workspace closes through its panel API. Closing an already-closed workspace fires nothing.
   * `restartConversation` and `clearConversation` reset an open workspace without this event.
   */
  WORKSPACE_CLOSE = 'workspace:close',

  /**
   * This event is fired before Carbon AI Chat processes a message received from a human agent from a service desk.
   * You can use this to filter messages before they are displayed to the end user.
   */
  HUMAN_AGENT_PRE_RECEIVE = 'human_agent:pre:receive',

  /**
   * This event is fired after Carbon AI Chat processes a message received from a human agent from a service desk.
   * You can use this to update your history store.
   */
  HUMAN_AGENT_RECEIVE = 'human_agent:receive',

  /**
   * This event is fired before Carbon AI Chat sends a message to a human agent from a service desk.
   * You can use this to filter messages before they are sent to the agent.
   */
  HUMAN_AGENT_PRE_SEND = 'human_agent:pre:send',

  /**
   * This event is fired after Carbon AI Chat sends a message to a human agent from a service desk.
   * You can use this to update your history store.
   */
  HUMAN_AGENT_SEND = 'human_agent:send',

  /**
   * This event is fired before a chat with a service desk has started. This occurs as soon as the user clicks the
   * "Request agent" button and before any attempt is made to communicate with the service desk.
   */
  HUMAN_AGENT_PRE_START_CHAT = 'human_agent:pre:startChat',

  /**
   * This event is fired before a chat with an agent is ended. This occurs after the user has selected "Yes" from the
   * confirmation modal but it can also be fired if the chat is ended by the agent. This isn't fired when a page
   * reload can't resume the chat; see {@link ServiceDeskPublicConfig.allowReconnect}. It also isn't fired if a request
   * for an agent is canceled. The human_agent:endChat event is fired in that case.
   */
  HUMAN_AGENT_PRE_END_CHAT = 'human_agent:pre:endChat',

  /**
   * This event is fired after a chat with an agent has ended. This is fired after {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT} but
   * can be fired both from the user leaving the chat or the agent ending the chat. A reload that can't resume the
   * chat ends it locally without this event.
   */
  HUMAN_AGENT_END_CHAT = 'human_agent:endChat',

  /**
   * This event is fired after Carbon AI Chat calls "areAnyAgentsOnline" for a service desk. It will report the value returned
   * from that call. This is particularly useful if some custom code wants to take action if no agents are online.
   */
  HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE = 'human_agent:areAnyAgentsOnline',

  /**
   * Fired when a new chunk in a user_defined response comes through.
   */
  CHUNK_USER_DEFINED_RESPONSE = 'chunk:userDefinedResponse',

  /**
   * This event is fired when the user interacts with the feedback controls on a message. This includes both the feedback
   * buttons (thumbs up/down) as well as the details popup where the user can submit additional information.
   *
   * In 2.0.0, editing this event doesn't change the saved feedback. See {@link BusEventFeedback}.
   */
  FEEDBACK = 'feedback',

  /**
   * This event is fired when the "stop streaming" button in the input field is clicked.
   */
  STOP_STREAMING = 'stopStreaming',

  /**
   * This event is fired whenever the public state returned by ChatInstance.getState() changes.
   * This includes changes to viewState, showUnreadIndicator, and other persisted state.
   *
   * @deprecated Use {@link ChatInstance.state} and call `state.select()` or `state.subscribe()` — removed in 2.0.0.
   */
  STATE_CHANGE = 'state:change',

  /**
   * Fired if the disclaimer is accepted.
   */
  DISCLAIMER_ACCEPTED = 'disclaimerAccepted',

  /**
   * Fired when a user clicks on navigation items in the chat header (homescreen button or overflow menu).
   */
  HEADER_MENU_CLICK = 'header:menuClick',
}

/**
 * The possible reasons why the view may be changed.
 *
 * @category Events
 */
export enum ViewChangeReason {
  /**
   * Indicates the Carbon AI Chat has loaded for the first time and a view is trying to open. If openChatByDefault is
   * true then the main window will be trying to open, otherwise the launcher will be trying to open.
   */
  WEB_CHAT_LOADED = 'webChatLoaded',

  /**
   * Indicates the user clicked on our built-in launcher button that opened the main window.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher.
   */
  LAUNCHER_CLICKED = 'launcherClicked',

  /**
   * Indicates the user clicked the built-in minimize button in the chat header, which closed the main window.
   * In 1.x, the button emits `main_window_minimized`; this enum retains `mainWindowMinimized`.
   */
  MAIN_WINDOW_MINIMIZED = 'mainWindowMinimized',

  /**
   * Indicates the view was changed by a call to {@link ChatInstance.changeView}.
   */
  CALLED_CHANGE_VIEW = 'calledChangeView',
}

/**
 * The different sources that can cause a send event to occur.
 *
 * @category Events
 * @category SDK
 */
export enum MessageSendSource {
  /**
   * The user has entered a value from the main input on the message list.
   */
  MESSAGE_INPUT = 'messageInput',

  /**
   * The user has entered a value from the input on the home screen.
   */
  HOME_SCREEN_INPUT = 'homeScreenInput',

  /**
   * The user clicked a button from an option response.
   */
  OPTION_BUTTON = 'optionButton',

  /**
   * The user selected a value from a dropdown for an option response.
   */
  OPTION_DROP_DOWN = 'optionDropDown',

  /**
   * The message was sent as an event history update.
   *
   * @deprecated The chat never sends with this source. Removed in 2.0.0.
   */
  HISTORY_UPDATE = 'historyUpdate',

  /**
   * Your code called `instance.messaging.send`, or the deprecated `instance.send`.
   */
  INSTANCE_SEND = 'instanceSend',

  /**
   * The user chose a value from the date picker.
   *
   * @deprecated Removed in 2.0.0, with the date response type. To ask for a date, send a
   * {@link MessageResponseTypes.USER_DEFINED | user_defined} response with your own date input, or an
   * {@link MessageResponseTypes.OPTION | option} response with date choices.
   */
  DATE_PICKER = 'datePicker',

  /**
   * The user clicked a post back button from a button response.
   */
  POST_BACK_BUTTON = 'postBackButton',

  /**
   * The user clicked a starter from the home screen.
   */
  HOME_SCREEN_STARTER = 'homeScreenStarter',

  /**
   * A default request for the welcome message was made.
   */
  WELCOME_REQUEST = 'welcomeRequest',

  /**
   * This is used for message events.
   *
   * @deprecated The chat never sends with this source. Removed in 2.0.0.
   */
  EVENT = 'event',

  /**
   * Some other source.
   *
   * @deprecated The chat never sends with this source. Removed in 2.0.0.
   */
  OTHER = 'other',
}

/**
 * The discriminating union of all the possible bus event types.
 * @category Events
 * @category SDK
 */
export interface BusEvent {
  /**
   * The type of this event.
   */
  type: BusEventType;
}

/**
 * @deprecated The chat never fires {@link BusEventType.CLOSE_PANEL_BUTTON_TOGGLED}. Listen for
 * {@link BusEventType.CUSTOM_PANEL_CLOSE} or {@link BusEventType.WORKSPACE_CLOSE} instead. Removed in 2.0.0.
 *
 * @category Events
 */
export interface BusEventClosePanelButtonClicked extends BusEvent {
  type: BusEventType.CLOSE_PANEL_BUTTON_TOGGLED;
}

/**
 * @category Events
 * @category SDK
 */
export interface BusEventPreReceive extends BusEvent {
  type: BusEventType.PRE_RECEIVE;

  /**
   * The message the chat is about to receive. A handler can edit it before the chat adds it.
   *
   * In 2.0.0, changing its `id` or `request_id` fails the call that added the message with a `TypeError`,
   * on every path. {@link ChatInstanceMessaging.upsertMessage} already fails this way when `id` changes.
   */
  data: MessageResponse;

  /**
   * Set to `true` to keep this message out of the conversation. The chat doesn't add it, and
   * {@link BusEventType.RECEIVE} doesn't fire. A message that streamed in fires this event when it
   * completes, so the chat removes what it already showed and ends the stream. A finished message
   * already stored under the same ID, such as one in an error state, stays as it was. You can set
   * this after an `await`, such as after a check on your server.
   */
  cancel?: boolean;
}

/**
 * @category Events
 * @category SDK
 */
export interface BusEventReceive extends BusEvent {
  type: BusEventType.RECEIVE;
  data: MessageResponse;
}

/**
 * Fires when a message leaves the send queue, before the chat sends it. Unless the message is
 * silent, it already shows in the conversation. Handlers can change the message that goes out,
 * but this event can't cancel the send.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventPreSend extends BusEvent {
  type: BusEventType.PRE_SEND;
  data: MessageRequest;

  /**
   * The source of the message being sent.
   */
  source: MessageSendSource;
}

/**
 * @category Events
 * @category SDK
 */
export interface BusEventSend extends BusEvent {
  type: BusEventType.SEND;
  data: MessageRequest;

  /**
   * The source of the message being sent.
   */
  source: MessageSendSource;
}

/**
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentPreReceive extends BusEvent {
  type: BusEventType.HUMAN_AGENT_PRE_RECEIVE;
  data: MessageResponse;
  responseUserProfile?: ResponseUserProfile;

  /**
   * Set to `true` to keep this message out of the conversation. The chat doesn't show it, and
   * {@link BusEventType.HUMAN_AGENT_RECEIVE} doesn't fire. This also works for the chat's own
   * status messages, such as the one that says an agent joined. The change such a message reports
   * still happens. You can set this after an `await`.
   */
  cancel?: boolean;
}

/**
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentReceive extends BusEvent {
  type: BusEventType.HUMAN_AGENT_RECEIVE;
  data: MessageResponse;
  responseUserProfile?: ResponseUserProfile;
}

/**
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentPreSend extends BusEvent {
  type: BusEventType.HUMAN_AGENT_PRE_SEND;
  data: MessageRequest;
  files: FileUpload[];

  /**
   * Set to `true` to stop this message. The chat doesn't show it or pass it to the service desk,
   * and {@link BusEventType.HUMAN_AGENT_SEND} doesn't fire. The input has already cleared what the
   * user submitted, files included, so they don't come back. You can set this after an `await`,
   * such as after asking the user to confirm.
   */
  cancel?: boolean;
}

/**
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentSend extends BusEvent {
  type: BusEventType.HUMAN_AGENT_SEND;
  data: MessageRequest;
  files: FileUpload[];
}

/**
 * Fires before the view state is updated in the store. This event is awaited, making it ideal for async operations like animations.
 *
 * **Event Timing:**
 * 1. VIEW_PRE_CHANGE fires (awaited)
 * 2. View state is updated in store
 * 3. VIEW_CHANGE fires (awaited)
 *
 * In 2.0.0, the chat doesn't wait for VIEW_CHANGE handlers in step 3.
 *
 * **Use cases:**
 * - Run animations before the view changes
 * - Modify the new view state before it's applied
 * - Cancel the view change entirely
 *
 * @category Events
 */
export interface BusEventViewPreChange extends BusEvent {
  type: BusEventType.VIEW_PRE_CHANGE;

  /**
   * The reason the view is changing.
   */
  reason: ViewChangeReason;

  /**
   * The previous view state before this event.
   */
  oldViewState: ViewState;

  /**
   * The new view state that Carbon AI Chat is going to switch to. This new state can be changed by the event handler.
   */
  newViewState: ViewState;

  /**
   * Set to `true` to cancel the view change. The view stays as it is, and
   * {@link BusEventType.VIEW_CHANGE} doesn't fire. You can set this after an `await`.
   */
  cancel?: boolean;

  /**
   * This is used by the event handler to indicate that the view change should be cancelled and Carbon AI Chat's view should
   * not be changed.
   *
   * @deprecated Use {@link BusEventViewPreChange.cancel} — removed in 2.0.0.
   */
  cancelViewChange: boolean;
}

/**
 * Fires after the view state has been updated in the store. This event is awaited, making it ideal for async operations that should happen after the view change.
 *
 * **Event Timing:**
 * 1. VIEW_PRE_CHANGE fires (awaited)
 * 2. View state is updated in store
 * 3. VIEW_CHANGE fires (awaited) ← You are here
 *
 * **Use cases:**
 * - React to completed view changes
 * - Run cleanup or follow-up animations
 * - Cancel and revert the view change (causes immediate revert without firing events)
 *
 * In 2.0.0, the chat doesn't wait for these handlers, and a handler can't change or revert the view. Put
 * work that must finish first in a {@link BusEventType.VIEW_PRE_CHANGE} handler, and change or cancel the
 * view there.
 *
 * @category Events
 */
export interface BusEventViewChange extends BusEvent {
  type: BusEventType.VIEW_CHANGE;

  /**
   * The reason the view is changing.
   */
  reason: ViewChangeReason;

  /**
   * The previous view state from before the view:pre:change event.
   */
  oldViewState: ViewState;

  /**
   * The new view state that Carbon AI Chat has switched to. The object is frozen, so a handler can't edit it in place.
   * To change the view, replace `newViewState` with a new object.
   *
   * In 2.0.0, replacing it doesn't change the view. Edit {@link BusEventViewPreChange.newViewState} instead.
   */
  newViewState: ViewState;

  /**
   * This is used by the event handler to indicate that the view change should be cancelled and Carbon AI Chat's view should
   * not be changed. Since the view has already changed when this event is fired, this property will cause the view to
   * change back. Note that the view change events are *not* fired when the view changes back.
   *
   * @deprecated Removed in 2.0.0. Set {@link BusEventViewPreChange.cancel} instead, which stops the change
   * before it happens.
   */
  cancelViewChange: boolean;
}

/**
 * @category Events
 * @category SDK
 */
export interface BusEventReset extends BusEvent {
  type: BusEventType.RESTART_CONVERSATION;
}

/**
 * @deprecated Removed in 2.0.0. To run code once the chat first renders, use
 * {@link ChatContainerProps.onAfterRender | onAfterRender}. For restored messages, listen for
 * {@link BusEventType.HISTORY_END}, or the `history:load` event in 2.0.0. To know when loading ends, watch
 * {@link ChatState.status | status} through {@link ChatInstance.state}: it reads `loading` while the chat
 * loads history and the welcome. In 2.0.0, read the `isHistoryLoaded` state field instead.
 *
 * @category Events
 */
export interface BusEventChatReady extends BusEvent {
  type: BusEventType.CHAT_READY;
}

/**
 * @category Events
 * @category SDK
 */
export interface BusEventPreReset extends BusEvent {
  type: BusEventType.PRE_RESTART_CONVERSATION;

  /**
   * Set to `true` to stop the restart. The conversation, its queued messages, and any agent chat
   * stay as they were. {@link BusEventType.RESTART_CONVERSATION} doesn't fire, and
   * {@link ChatInstanceMessaging.restartConversation} resolves. One write doesn't come back: an
   * {@link ChatInstanceMessaging.upsertMessage} call that was still waiting on its updater when the
   * restart began is dropped, even if you cancel. If that call was completing a streamed message,
   * the message keeps streaming until your next upsert for it. You can set this after an `await`,
   * such as after asking the user to confirm.
   */
  cancel?: boolean;
}

/**
 * This describes a custom event that can be authored with the button response type of type "option". When clicked,
 * this event will fire and provide information authored in the custom event.
 *
 * @category Events
 */
export interface BusEventMessageItemCustom extends BusEvent {
  type: BusEventType.MESSAGE_ITEM_CUSTOM;

  /**
   * The button item that triggered this custom event.
   */
  messageItem: ButtonItem;

  /**
   * The full message response that contained the button item that triggered this custom event.
   */
  fullMessage: MessageResponse;
}

/**
 * Used to populate user_defined responses. Please see the React or web component documentation as usage of this
 * differs based on implementation.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventUserDefinedResponse extends BusEvent {
  type: BusEventType.USER_DEFINED_RESPONSE;
  data: {
    /**
     * The individual message item that is being displayed in this custom response.
     */
    message: GenericItem;

    /**
     * The full message (response or request) that contains the message item.
     */
    fullMessage: Message;

    /**
     * The slot name for users of the web components cds-aichat-container or cds-aichat-custom-element.
     */
    slot?: string;

    /**
     * The current {@link MessageState} of the containing message at the moment this event
     * fired. Carbon AI Chat populates this whenever it has a recorded lifecycle state for
     * the message — including messages produced through
     * {@link ChatInstanceMessaging.upsertMessage}, {@link ChatInstanceMessaging.addMessage},
     * and the final-response transition of {@link ChatInstanceMessaging.addMessageChunk}.
     * See {@link MessageState} for the lifecycle values.
     */
    state?: MessageState;
  };
}

/**
 * @category Events
 */
export interface BusEventChunkUserDefinedResponse extends BusEvent {
  type: BusEventType.CHUNK_USER_DEFINED_RESPONSE;
  data: {
    /**
     * The item from this chunk alone (its `partial_item` or `complete_item`), not the item merged from earlier
     * chunks.
     */
    messageItem: DeepPartial<GenericItem>;

    /**
     * The full chunk that contained the user defined response.
     */
    chunk: PartialOrCompleteItemChunk;

    /**
     * The slot name for users of the web components cds-aichat-container or cds-aichat-custom-element.
     */
    slot?: string;
  };
}

/**
 * Used to populate custom message footer slots.
 *
 * @category Events
 */
export interface BusEventCustomFooterSlot extends BusEvent {
  type: BusEventType.CUSTOM_FOOTER_SLOT;
  data: {
    /**
     * The unique identifier for this footer slot.
     */
    slotName: string;
    /**
     * The message item that is being rendered.
     */
    messageItem: GenericItem;
    /**
     * The assistant response object that contains the messageItem.
     */
    message: MessageResponse;
    /**
     * Any additional data to be passed to the render function.
     */
    additionalData?: unknown;
  };
}

/**
 * Used to populate the custom footer slot below a user message.
 *
 * This fires once per user message each time it enters the store, which includes a history restore. Three kinds of message get no footer and
 * so fire nothing: a silent message, which never renders; a message carrying only file attachments, which renders
 * its chips without a bubble; and a message typed to a human agent, which the chat sends on a separate path.
 *
 * @category Events
 */
export interface BusEventCustomRequestFooterSlot extends BusEvent {
  type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT;
  data: {
    /**
     * The unique identifier for this footer slot. Treat it as opaque: it is a key for your render function, not a
     * reference you can parse. It is also regenerated when the chat restores a message from history, so don't key
     * durable state off it.
     */
    slotName: string;
    /**
     * The message as the user submitted it, which is what the bubble on screen shows. A
     * {@link BusEventType.PRE_SEND} handler runs later and may rewrite the text the assistant receives, so this can
     * differ from what was sent.
     */
    message: MessageRequest;
  };
}

/**
 * The event is fired whenever the widget begins processing a list of messages that have been loaded from history.
 * This event may be fired not only when the history is first loaded but it may be fired later during the life of
 * the widget if additional messages are loaded from history.
 *
 * This event is fired when this process begins, before {@link BusEventType.HISTORY_END}. Messages loaded from history
 * fire no {@link BusEventType.PRE_RECEIVE} or {@link BusEventType.RECEIVE} events.
 *
 * @deprecated Removed in 2.0.0. To edit restored messages in 2.0.0, use the `history:pre:load` event,
 * which fires before the chat adds them to the conversation.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventHistoryBegin extends BusEvent {
  /**
   * The discriminating type of this event.
   */
  type: BusEventType.HISTORY_BEGIN;

  /**
   * The list of all the messages that are being loaded by this history event.
   */
  messages: Message[];

  /**
   * Indicates that modifications were made to the given messages and that updates to those messages should be saved in
   * the history store. This is similar to the update behavior of the "pre:receive" event that is handled
   * automatically.
   *
   * @deprecated The chat never reads this field. Removed in 2.0.0.
   */
  updateMessageIDs?: string[];
}

/**
 * The event is fired whenever the widget begins processing a list of messages that have been loaded from history.
 * This event may be fired not only when the history is first loaded but it may be fired later during the life of
 * the widget if additional messages are loaded from history.
 *
 * This event is fired when this process ends, after {@link BusEventType.HISTORY_BEGIN}. Messages loaded from history
 * fire no {@link BusEventType.PRE_RECEIVE} or {@link BusEventType.RECEIVE} events.
 *
 * @deprecated Removed in 2.0.0. In 2.0.0, listen for the `history:load` event instead, which fires after
 * the chat adds the restored messages to the conversation.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventHistoryEnd extends BusEvent {
  /**
   * The discriminating type of this event.
   */
  type: BusEventType.HISTORY_END;

  /**
   * The list of all the messages that were loaded by this history event.
   */
  messages: Message[];
}

/**
 * @category Events
 */
export interface BusEventCustomPanelPreOpen extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_PRE_OPEN;
}

/**
 * @category Events
 */
export interface BusEventCustomPanelOpen extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_OPEN;
}

/**
 * @category Events
 */
export interface BusEventCustomPanelPreClose extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_PRE_CLOSE;
}

/**
 * @category Events
 */
export interface BusEventCustomPanelClose extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_CLOSE;
}

/**
 * Fired when the user selects the new chat option in the chat header menu.
 *
 * @category Events
 */
export interface BusEventHistoryPanelNewChat extends BusEvent {
  type: BusEventType.HISTORY_PANEL_NEW_CHAT;
}

/**
 * Fired when the user picks "View chats" in the mobile header menu, before the history panel opens. The chat doesn't
 * wait for handlers, so a handler can't delay or stop the open.
 *
 * @category Events
 */
export interface BusEventHistoryPanelPreOpen extends BusEvent {
  type: BusEventType.HISTORY_PANEL_PRE_OPEN;
}

/**
 * @category Events
 */
export interface BusEventWorkspacePreOpen extends BusEvent {
  type: BusEventType.WORKSPACE_PRE_OPEN;
  data: {
    /**
     * The ID of the given workspace.
     */
    workspaceId?: string;

    /**
     * Additional meta data.
     */
    additionalData?: unknown;

    /**
     * The individual message item that is being displayed in this custom response.
     */
    message: GenericItem;

    /**
     * The full message response that contains the message item.
     */
    fullMessage: MessageResponse;

    /**
     * The ID of the message whose preview card opened the workspace. It's missing when code
     * opened the workspace, and after the conversation restarts. To change that message, call
     * {@link ChatInstanceMessaging.upsertMessage} with this ID instead of editing this event.
     */
    messageID?: string;

    /**
     * The ID of the preview card item that opened the workspace, the same ID that item has in
     * {@link ChatState.messageItems}. It's missing when code opened the workspace, and after
     * the conversation restarts.
     */
    itemID?: string;
  };
}

/**
 * @category Events
 */
export interface BusEventWorkspaceOpen extends BusEvent {
  type: BusEventType.WORKSPACE_OPEN;
  data: {
    /**
     * The ID of the given workspace.
     */
    workspaceId?: string;

    /**
     * Additional meta data.
     */
    additionalData?: unknown;

    /**
     * The individual message item that is being displayed in this custom response.
     */
    message: GenericItem;

    /**
     * The full message response that contains the message item.
     */
    fullMessage: MessageResponse;

    /**
     * The ID of the message whose preview card opened the workspace. It's missing when code
     * opened the workspace, and after the conversation restarts. To change that message, call
     * {@link ChatInstanceMessaging.upsertMessage} with this ID instead of editing this event.
     */
    messageID?: string;

    /**
     * The ID of the preview card item that opened the workspace, the same ID that item has in
     * {@link ChatState.messageItems}. It's missing when code opened the workspace, and after
     * the conversation restarts.
     */
    itemID?: string;
  };
}

/**
 * @category Events
 */
export interface BusEventWorkspacePreClose extends BusEvent {
  type: BusEventType.WORKSPACE_PRE_CLOSE;
  data: {
    /**
     * The ID of the given workspace.
     */
    workspaceId?: string;

    /**
     * Additional meta data.
     */
    additionalData?: unknown;

    /**
     * The individual message item that is being displayed in this custom response.
     */
    message: GenericItem;

    /**
     * The full message response that contains the message item.
     */
    fullMessage: MessageResponse;

    /**
     * The ID of the message whose preview card opened the workspace. It's missing when code
     * opened the workspace, and after the conversation restarts. To change that message, call
     * {@link ChatInstanceMessaging.upsertMessage} with this ID instead of editing this event.
     */
    messageID?: string;

    /**
     * The ID of the preview card item that opened the workspace, the same ID that item has in
     * {@link ChatState.messageItems}. It's missing when code opened the workspace, and after
     * the conversation restarts.
     */
    itemID?: string;
  };
}

/**
 * @category Events
 */
export interface BusEventWorkspaceClose extends BusEvent {
  type: BusEventType.WORKSPACE_CLOSE;
  data: {
    /**
     * The ID of the given workspace.
     */
    workspaceId?: string;

    /**
     * Additional meta data.
     */
    additionalData?: unknown;

    /**
     * The individual message item that is being displayed in this custom response.
     */
    message: GenericItem;

    /**
     * The full message response that contains the message item.
     */
    fullMessage: MessageResponse;

    /**
     * The ID of the message whose preview card opened the workspace. It's missing when code
     * opened the workspace, and after the conversation restarts. To change that message, call
     * {@link ChatInstanceMessaging.upsertMessage} with this ID instead of editing this event.
     */
    messageID?: string;

    /**
     * The ID of the preview card item that opened the workspace, the same ID that item has in
     * {@link ChatState.messageItems}. It's missing when code opened the workspace, and after
     * the conversation restarts.
     */
    itemID?: string;
  };
}

/**
 * This event is fired before the user is connected to a service desk. This occurs as soon as the user clicks the
 * "Request agent" button and before any attempt is made to communicate with the service desk.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentPreStartChat<
  TPayloadType = unknown,
> extends BusEvent {
  /**
   * The type of the event.
   */
  type: BusEventType.HUMAN_AGENT_PRE_START_CHAT;

  /**
   * The message that was used to trigger the connection to the agent.
   */
  message: MessageResponse;

  /**
   * Set to `true` to cancel the start. The chat doesn't contact the service desk, and it fires
   * {@link BusEventType.HUMAN_AGENT_END_CHAT} with `requestCancelled` set. A start from
   * {@link ChatInstanceServiceDeskActions.startConversation} resolves. You can set this after an
   * `await`.
   */
  cancel?: boolean;

  /**
   * This flag can be set by a listener to indicate that the connection process should be cancelled.
   *
   * @deprecated Use {@link BusEventHumanAgentPreStartChat.cancel} — removed in 2.0.0.
   */
  cancelStartChat?: boolean;

  /**
   * Some arbitrary payload of data that will be passed to the service desk when a chat is started.
   * When {@link ChatInstanceServiceDeskActions.startConversation} passes a `payload`, the event
   * arrives with it set, and a listener can replace it.
   */
  preStartChatPayload?: TPayloadType;
}

/**
 * This event is fired before a chat with an agent is ended. This occurs after the user has selected "Yes" from the
 * confirmation modal but it can also be fired if the chat is ended by the agent.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentPreEndChat<
  TPayloadType = unknown,
> extends BusEvent {
  /**
   * The type of the event.
   */
  type: BusEventType.HUMAN_AGENT_PRE_END_CHAT;

  /**
   * Indicates if the chat was ended by the agent.
   */
  endedByHumanAgent: boolean;

  /**
   * An arbitrary payload object that a listener may set. This payload will be passed to the service desk
   * ServiceDesk endChat function.
   */
  preEndChatPayload: TPayloadType;

  /**
   * Set to `true` to keep the agent chat going. The chat doesn't end it or call
   * {@link ServiceDesk.endChat}, and {@link BusEventType.HUMAN_AGENT_END_CHAT} doesn't fire. A call to
   * {@link ChatInstanceServiceDeskActions.endConversation} resolves. You can set this after an
   * `await`.
   */
  cancel?: boolean;

  /**
   * This value may be set by a listener to indicate that the process of ending the chat should be canceled.
   *
   * @deprecated Use {@link BusEventHumanAgentPreEndChat.cancel} — removed in 2.0.0.
   */
  cancelEndChat: boolean;
}

/**
 * This event is fired after a chat with an agent has ended. This is fired after {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT} but
 * can be fired both from the user leaving the chat or the agent ending the chat.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentEndChat extends BusEvent {
  /**
   * The type of the event.
   */
  type: BusEventType.HUMAN_AGENT_END_CHAT;

  /**
   * Indicates if the chat was ended by the agent.
   */
  endedByHumanAgent: boolean;

  /**
   * Indicates if the chat was ended because the request for an agent was cancelled or an error occurred while
   * starting the chat. This means the start never fully started.
   */
  requestCancelled: boolean;
}

/**
 * This event is fired after Carbon AI Chat calls "areAnyAgentsOnline" for a service desk. It will report the value returned
 * from that call. This is particularly useful if some custom code wants to take action if no agents are online.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentAreAnyAgentsOnline extends BusEvent {
  /**
   * The type of the event.
   */
  type: BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE;

  /**
   * The result that was returned from "areAnyAgentsOnline". If an error occurred, this will be
   * {@link HumanAgentsOnlineStatus.OFFLINE}.
   */
  areAnyAgentsOnline: HumanAgentsOnlineStatus;
}

/**
 * The ways the user may interact with the feedback controls.
 *
 * @category Events
 */
export enum FeedbackInteractionType {
  /**
   * Indicates the details popup was opened after the user clicked one of the feedback buttons.
   */
  DETAILS_OPENED = 'detailsOpened',

  /**
   * Indicates the details popup was closed after the user clicked the "X" button to close it or if the user clicked the
   * feedback button that opened it.
   */
  DETAILS_CLOSED = 'detailsClosed',

  /**
   * Indicates feedback was submitted. This includes both when the details panel is open and submitted as well as when
   * the user clicks a feedback button and the details are not shown.
   */
  SUBMITTED = 'submitted',
}

/**
 * This event is fired when the user interacts with the feedback controls on a message. This includes both the feedback
 * buttons (thumbs up/down) as well as the details popup where the user can submit additional information.
 *
 * In 2.0.0, editing this event doesn't change the saved feedback, and `isPositive` is read-only. To change the
 * saved `text` or `categories` in 2.0.0, edit them in the `pre:feedback` event. It fires before the chat saves a
 * submission and before the details popup opens, but not when the popup closes.
 *
 * @category Events
 */
export interface BusEventFeedback extends BusEvent {
  /**
   * The message item for which feedback was provided.
   */
  messageItem: GenericItem;

  /**
   * The message for which feedback was provided.
   */
  message: MessageResponse;

  /**
   * Indicates if the user is providing positive or negative feedback.
   */
  isPositive: boolean;

  /**
   * The type of interaction the user had with the feedback.
   */
  interactionType: FeedbackInteractionType;

  /**
   * When submitting feedback details, this is the text the user entered into the text field (if visible).
   */
  text?: string;

  /**
   * When submitting feedback details, this is the list of categories the user selected (if visible).
   */
  categories?: string[];
}

/**
 * This event is fired whenever the public state returned by ChatInstance.getState() changes.
 * This includes changes to viewState, showUnreadIndicator, and other persisted state.
 *
 * @category Events
 * @deprecated Use {@link ChatInstance.state} and call `state.select()` or `state.subscribe()` — removed in 2.0.0.
 */
export interface BusEventStateChange extends BusEvent {
  /**
   * The type of the event.
   */
  type: BusEventType.STATE_CHANGE;

  /**
   * The previous state before the change.
   */
  previousState: PublicChatState;

  /**
   * The new state after the change.
   */
  newState: PublicChatState;
}

/**
 * The type of navigation item clicked in the header.
 *
 * @category Events
 */
export enum HeaderMenuClickType {
  /**
   * The homescreen/back button was clicked.
   */
  HOMESCREEN_BUTTON = 'homescreenButton',

  /**
   * The overflow menu button was clicked (menu opened).
   */
  OVERFLOW_MENU_OPENED = 'overflowMenuOpened',

  /**
   * An item in the overflow menu was clicked. A link item, one with {@link CustomMenuOption.href}, navigates without
   * firing this event.
   */
  OVERFLOW_MENU_ITEM = 'overflowMenuItem',
}

/**
 * This event is fired when a user clicks on navigation items in the chat header.
 * This includes the homescreen button and overflow menu items.
 *
 * @category Events
 */
export interface BusEventHeaderMenuClick extends BusEvent {
  /**
   * The type of the event.
   */
  type: BusEventType.HEADER_MENU_CLICK;

  /**
   * The type of navigation item that was clicked.
   */
  clickType: HeaderMenuClickType;

  /**
   * For overflow menu items, this is the index of the item clicked.
   * For homescreen button, this will be undefined.
   */
  menuItemIndex?: number;

  /**
   * For overflow menu items, this is the text label of the item clicked.
   * For homescreen button, this will be the back button label.
   */
  menuItemText?: string;
}

/**
 * The possible reasons why the chat window may be opened.
 *
 * @category Events
 */
export enum MainWindowOpenReason {
  /**
   * Indicates the user clicked on our built-in launcher button that opened the main window.
   */
  DEFAULT_LAUNCHER = 'default_launcher',

  /**
   * Indicates the main window was opened because {@link PublicConfig.openChatByDefault} was set to true.
   */
  OPEN_BY_DEFAULT = 'open_by_default',

  /**
   * Indicates the main window was opened as a result of session history.
   */
  SESSION_HISTORY = 'session_history',
}

/**
 * The possible reasons why the chat window may be closed.
 *
 * @category Events
 */
export enum MainWindowCloseReason {
  /**
   * Indicates the user clicked on our built-in minimize button that closed to the launcher.
   */
  DEFAULT_MINIMIZE = 'default_minimize',

  /**
   * Indicates the user clicked the close and restart button that minimized to the launcher.
   */
  MAIN_WINDOW_CLOSED_AND_RESTARTED = 'main_window_closed_and_restarted',
}

/**
 * The payload each conversation event delivers, keyed by its {@link BusEventType}. A handler
 * registered on a conversation with no interface receives the payload listed here for its event, so
 * it reads the fields without a cast. {@link BusEventType.STOP_STREAMING} has no fields beyond
 * `type`, so it maps to {@link BusEvent}.
 *
 * @category Events
 * @category SDK
 */
export interface ChatSDKEventMap {
  /**
   * The payload of {@link BusEventType.PRE_SEND}.
   */
  [BusEventType.PRE_SEND]: BusEventPreSend;
  /**
   * The payload of {@link BusEventType.SEND}.
   */
  [BusEventType.SEND]: BusEventSend;
  /**
   * The payload of {@link BusEventType.PRE_RECEIVE}.
   */
  [BusEventType.PRE_RECEIVE]: BusEventPreReceive;
  /**
   * The payload of {@link BusEventType.RECEIVE}.
   */
  [BusEventType.RECEIVE]: BusEventReceive;
  /**
   * The payload of {@link BusEventType.USER_DEFINED_RESPONSE}.
   */
  [BusEventType.USER_DEFINED_RESPONSE]: BusEventUserDefinedResponse;
  /**
   * The payload of {@link BusEventType.STOP_STREAMING}.
   */
  [BusEventType.STOP_STREAMING]: BusEvent;
  /**
   * The payload of {@link BusEventType.HISTORY_BEGIN}.
   */
  [BusEventType.HISTORY_BEGIN]: BusEventHistoryBegin;
  /**
   * The payload of {@link BusEventType.HISTORY_END}.
   */
  [BusEventType.HISTORY_END]: BusEventHistoryEnd;
  /**
   * The payload of {@link BusEventType.PRE_RESTART_CONVERSATION}.
   */
  [BusEventType.PRE_RESTART_CONVERSATION]: BusEventPreReset;
  /**
   * The payload of {@link BusEventType.RESTART_CONVERSATION}.
   */
  [BusEventType.RESTART_CONVERSATION]: BusEventReset;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_PRE_RECEIVE}.
   */
  [BusEventType.HUMAN_AGENT_PRE_RECEIVE]: BusEventHumanAgentPreReceive;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_RECEIVE}.
   */
  [BusEventType.HUMAN_AGENT_RECEIVE]: BusEventHumanAgentReceive;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_PRE_SEND}.
   */
  [BusEventType.HUMAN_AGENT_PRE_SEND]: BusEventHumanAgentPreSend;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_SEND}.
   */
  [BusEventType.HUMAN_AGENT_SEND]: BusEventHumanAgentSend;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_PRE_START_CHAT}.
   */
  [BusEventType.HUMAN_AGENT_PRE_START_CHAT]: BusEventHumanAgentPreStartChat;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT}.
   */
  [BusEventType.HUMAN_AGENT_PRE_END_CHAT]: BusEventHumanAgentPreEndChat;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_END_CHAT}.
   */
  [BusEventType.HUMAN_AGENT_END_CHAT]: BusEventHumanAgentEndChat;
  /**
   * The payload of {@link BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE}.
   */
  [BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE]: BusEventHumanAgentAreAnyAgentsOnline;
}

/**
 * The payload each event delivers, keyed by its {@link BusEventType}. A handler passed to
 * {@link ChatInstance.on} or {@link ChatInstance.once} for one event type receives the payload listed
 * here, so it reads the fields without a cast. {@link BusEventType.STOP_STREAMING} and
 * {@link BusEventType.DISCLAIMER_ACCEPTED} have no fields beyond `type`, so they map to
 * {@link BusEvent}.
 *
 * @example Name the payload of an event
 * ```ts
 * import { BusEventType, type BusEventMap } from "@carbon/ai-chat";
 *
 * // The same type as BusEventViewChange.
 * type ViewChange = BusEventMap[BusEventType.VIEW_CHANGE];
 * ```
 *
 * @category Events
 */
export interface BusEventMap extends ChatSDKEventMap {
  /**
   * The payload of {@link BusEventType.CLOSE_PANEL_BUTTON_TOGGLED}.
   */
  [BusEventType.CLOSE_PANEL_BUTTON_TOGGLED]: BusEventClosePanelButtonClicked;
  /**
   * The payload of {@link BusEventType.VIEW_PRE_CHANGE}.
   */
  [BusEventType.VIEW_PRE_CHANGE]: BusEventViewPreChange;
  /**
   * The payload of {@link BusEventType.VIEW_CHANGE}.
   */
  [BusEventType.VIEW_CHANGE]: BusEventViewChange;
  /**
   * The payload of {@link BusEventType.MESSAGE_ITEM_CUSTOM}.
   */
  [BusEventType.MESSAGE_ITEM_CUSTOM]: BusEventMessageItemCustom;
  /**
   * The payload of {@link BusEventType.CUSTOM_FOOTER_SLOT}.
   */
  [BusEventType.CUSTOM_FOOTER_SLOT]: BusEventCustomFooterSlot;
  /**
   * The payload of {@link BusEventType.CUSTOM_REQUEST_FOOTER_SLOT}.
   */
  [BusEventType.CUSTOM_REQUEST_FOOTER_SLOT]: BusEventCustomRequestFooterSlot;
  /**
   * The payload of {@link BusEventType.HISTORY_PANEL_NEW_CHAT}.
   */
  [BusEventType.HISTORY_PANEL_NEW_CHAT]: BusEventHistoryPanelNewChat;
  /**
   * The payload of {@link BusEventType.HISTORY_PANEL_PRE_OPEN}.
   */
  [BusEventType.HISTORY_PANEL_PRE_OPEN]: BusEventHistoryPanelPreOpen;
  /**
   * The payload of {@link BusEventType.CHAT_READY}.
   */
  [BusEventType.CHAT_READY]: BusEventChatReady;
  /**
   * The payload of {@link BusEventType.CUSTOM_PANEL_PRE_OPEN}.
   */
  [BusEventType.CUSTOM_PANEL_PRE_OPEN]: BusEventCustomPanelPreOpen;
  /**
   * The payload of {@link BusEventType.CUSTOM_PANEL_OPEN}.
   */
  [BusEventType.CUSTOM_PANEL_OPEN]: BusEventCustomPanelOpen;
  /**
   * The payload of {@link BusEventType.CUSTOM_PANEL_PRE_CLOSE}.
   */
  [BusEventType.CUSTOM_PANEL_PRE_CLOSE]: BusEventCustomPanelPreClose;
  /**
   * The payload of {@link BusEventType.CUSTOM_PANEL_CLOSE}.
   */
  [BusEventType.CUSTOM_PANEL_CLOSE]: BusEventCustomPanelClose;
  /**
   * The payload of {@link BusEventType.WORKSPACE_PRE_OPEN}.
   */
  [BusEventType.WORKSPACE_PRE_OPEN]: BusEventWorkspacePreOpen;
  /**
   * The payload of {@link BusEventType.WORKSPACE_OPEN}.
   */
  [BusEventType.WORKSPACE_OPEN]: BusEventWorkspaceOpen;
  /**
   * The payload of {@link BusEventType.WORKSPACE_PRE_CLOSE}.
   */
  [BusEventType.WORKSPACE_PRE_CLOSE]: BusEventWorkspacePreClose;
  /**
   * The payload of {@link BusEventType.WORKSPACE_CLOSE}.
   */
  [BusEventType.WORKSPACE_CLOSE]: BusEventWorkspaceClose;
  /**
   * The payload of {@link BusEventType.CHUNK_USER_DEFINED_RESPONSE}.
   */
  [BusEventType.CHUNK_USER_DEFINED_RESPONSE]: BusEventChunkUserDefinedResponse;
  /**
   * The payload of {@link BusEventType.FEEDBACK}.
   */
  [BusEventType.FEEDBACK]: BusEventFeedback;
  /**
   * The payload of {@link BusEventType.STATE_CHANGE}.
   */
  [BusEventType.STATE_CHANGE]: BusEventStateChange;
  /**
   * The payload of {@link BusEventType.DISCLAIMER_ACCEPTED}.
   */
  [BusEventType.DISCLAIMER_ACCEPTED]: BusEvent;
  /**
   * The payload of {@link BusEventType.HEADER_MENU_CLICK}.
   */
  [BusEventType.HEADER_MENU_CLICK]: BusEventHeaderMenuClick;
}
