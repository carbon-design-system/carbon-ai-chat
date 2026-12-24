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
   * Fired before the chat stores a completed assistant message. Handlers can change the message, or cancel it.
   */
  PRE_RECEIVE = 'pre:receive',

  /**
   * Fired after the chat stores a completed assistant message. The chat doesn't wait for its handlers.
   */
  RECEIVE = 'receive',

  /**
   * Fired when a send starts, before the message shows. Handlers can change the message, or cancel the send.
   */
  PRE_SEND = 'pre:send',

  /**
   * Fired when a message leaves the send queue, just before the chat calls customSendMessage. The chat doesn't wait
   * for its handlers.
   */
  SEND = 'send',

  /**
   * Fired before the view changes (e.g. when the chat window closes). Handlers can change the new view, or cancel
   * the change.
   */
  VIEW_PRE_CHANGE = 'view:pre:change',

  /**
   * Fired after the view changes (e.g. when the chat window closes). The chat doesn't wait for its handlers.
   */
  VIEW_CHANGE = 'view:change',

  /**
   * Fired when a button response item with button_type "custom_event" is clicked.
   * Provides the originating button item and the full message payload to handlers. A read-only notice.
   */
  MESSAGE_ITEM_CUSTOM = 'messageItemCustom',

  /**
   * Fired when a userDefined message is received, so you can render into its slot. A read-only notice.
   */
  USER_DEFINED_RESPONSE = 'userDefinedResponse',

  /**
   * Fired when a message with custom_footer_slot.is_on is received, so you can render into its slot. A read-only
   * notice.
   */
  CUSTOM_FOOTER_SLOT = 'customFooterSlot',

  /**
   * Fired when a user message gets a custom footer slot, so you can attach your own content below it. A read-only
   * notice.
   */
  CUSTOM_REQUEST_FOOTER_SLOT = 'customRequestFooterSlot',

  /**
   * Fired before the chat adds messages restored from history. Handlers can edit each message, or cancel the load.
   */
  HISTORY_PRE_LOAD = 'history:pre:load',

  /**
   * Fired after the chat adds messages restored from history. A read-only notice.
   */
  HISTORY_LOAD = 'history:load',

  /**
   * Fired when new chat option within the chat header menu is selected.
   */
  HISTORY_PANEL_NEW_CHAT = 'history:newChat',

  /**
   * Fired before the history panel opens, from `customPanels.getPanel(PanelType.HISTORY).open()` or the "View chats"
   * item in the mobile header menu. Handlers can cancel the open.
   */
  HISTORY_PANEL_PRE_OPEN = 'historyPanel:pre:open',

  /**
   * Fired before a conversation restarts. Handlers can cancel the restart.
   */
  PRE_RESTART_CONVERSATION = 'pre:restartConversation',

  /**
   * Fired after a conversation restarts, before the chat loads the new one. The chat doesn't wait for its handlers.
   */
  RESTART_CONVERSATION = 'restartConversation',

  /**
   * When the chat has finished hydrating from history or welcome node request. The chat doesn't wait for its
   * handlers.
   *
   * @deprecated Removed in 2.0.0. To run code once the chat first renders, use
   * {@link ChatContainerProps.onAfterRender | onAfterRender}. For restored messages, listen for
   * {@link BusEventType.HISTORY_LOAD}. To know when loading ends, watch
   * {@link ChatState.status | status} through {@link ChatInstance.state}: it reads `loading` while the chat
   * loads history and the welcome. In 2.0.0, read the `isHistoryLoaded` state field instead.
   */
  CHAT_READY = 'chat:ready',

  /**
   * Fired before the default custom panel opens, while `customPanels.default.isOpen` still reads `false`. The chat
   * waits for its handlers. Set `cancel` to keep the panel closed. See {@link BusEventCustomPanelPreOpen}.
   *
   * Another panel covering or uncovering the custom panel, such as the error panel, fires none of the
   * `customPanel` events.
   */
  CUSTOM_PANEL_PRE_OPEN = 'customPanel:pre:open',

  /**
   * Fired after the default custom panel opens, once its open transition ends. With no transition to run, it fires
   * as soon as `customPanels.default.isOpen` turns `true`. See {@link BusEventCustomPanelOpen}.
   */
  CUSTOM_PANEL_OPEN = 'customPanel:open',

  /**
   * Fired before the default custom panel closes, while `customPanels.default.isOpen` still reads `true`. The chat
   * waits for its handlers. Set `cancel` to keep the panel open. A restart or a clear closes the panel anyway. See
   * {@link BusEventCustomPanelPreClose}.
   */
  CUSTOM_PANEL_PRE_CLOSE = 'customPanel:pre:close',

  /**
   * Fired after the default custom panel closes, once its close transition ends. With no transition to run, it
   * fires as soon as `customPanels.default.isOpen` turns `false`. See {@link BusEventCustomPanelClose}.
   */
  CUSTOM_PANEL_CLOSE = 'customPanel:close',

  /**
   * Fired before a workspace opens, before the chat stores its ID or data. The chat waits for its handlers. Set
   * `cancel` to stop the open. See {@link BusEventWorkspacePreOpen}.
   */
  WORKSPACE_PRE_OPEN = 'workspace:pre:open',

  /**
   * Fired after a workspace opens. The chat doesn't wait for its handlers. See {@link BusEventWorkspaceOpen}.
   */
  WORKSPACE_OPEN = 'workspace:open',

  /**
   * Fired before an open workspace closes through its panel API. The chat waits for its handlers. Set `cancel` to
   * keep it open. Closing a workspace that's already closed fires nothing. `restartConversation` and
   * `clearConversation` reset an open workspace without firing its close events or calling its close handlers. See
   * {@link BusEventWorkspacePreClose}.
   */
  WORKSPACE_PRE_CLOSE = 'workspace:pre:close',

  /**
   * Fired after an open workspace closes through its panel API. The chat doesn't wait for its handlers. Closing an
   * already-closed workspace fires nothing. `restartConversation` and `clearConversation` reset an open workspace
   * without this event.
   */
  WORKSPACE_CLOSE = 'workspace:close',

  /**
   * Fires before the chat shows a message from a human agent, including the chat's own status messages, such as the
   * one that says an agent joined. Handlers can edit the message or cancel it.
   */
  HUMAN_AGENT_PRE_RECEIVE = 'human_agent:pre:receive',

  /**
   * Fires after the chat adds a message from a human agent. A read-only notice: the chat doesn't wait for its
   * handlers. You can use this to update your history store.
   */
  HUMAN_AGENT_RECEIVE = 'human_agent:receive',

  /**
   * Fires before the chat shows the user's message and passes it to the service desk. Handlers can edit the message
   * or cancel it.
   */
  HUMAN_AGENT_PRE_SEND = 'human_agent:pre:send',

  /**
   * Fires after the service desk accepts the user's message. A read-only notice: the chat doesn't wait for its
   * handlers. You can use this to update your history store.
   */
  HUMAN_AGENT_SEND = 'human_agent:send',

  /**
   * Fires before a chat with a service desk starts: as soon as the user clicks the "Request agent" button, or when
   * your code starts one, and before the chat contacts the service desk. Handlers can set a payload for the desk or
   * cancel the start.
   */
  HUMAN_AGENT_PRE_START_CHAT = 'human_agent:pre:startChat',

  /**
   * Fires before a chat with an agent ends: after the user confirms they want to end it, when your code ends it, when
   * the agent ends it, on a restart, and when the chat is destroyed. Only an end by the user or your code can be
   * canceled. This isn't fired when a page reload can't resume the chat; see
   * {@link ServiceDeskPublicConfig.allowReconnect}. It also isn't fired when anything but the agent ends a request
   * for an agent before an agent joins. The human_agent:endChat event is fired in that case.
   */
  HUMAN_AGENT_PRE_END_CHAT = 'human_agent:pre:endChat',

  /**
   * Fires after a chat with an agent ends, or after a request for an agent ends before one joins. A read-only notice:
   * the chat doesn't wait for its handlers. A reload that can't resume the chat ends it locally without this event.
   */
  HUMAN_AGENT_END_CHAT = 'human_agent:endChat',

  /**
   * Fires after the chat calls "areAnyAgentsOnline" for a service desk, with the value it returned. A read-only notice:
   * the chat doesn't wait for its handlers. This is useful if your code wants to act when no agents are online.
   */
  HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE = 'human_agent:areAnyAgentsOnline',

  /**
   * Fired when a new chunk in a user_defined response comes through. A read-only notice.
   */
  CHUNK_USER_DEFINED_RESPONSE = 'chunk:userDefinedResponse',

  /**
   * Fired before a feedback interaction takes effect: when the user submits feedback, or opens the details popup.
   * Handlers can edit the submitted text and categories, or cancel the interaction.
   */
  PRE_FEEDBACK = 'pre:feedback',

  /**
   * This event is fired when the user interacts with the feedback controls on a message. This includes both the feedback
   * buttons (thumbs up/down) as well as the details popup where the user can submit additional information. A
   * read-only notice: to change what the chat saves, use {@link BusEventType.PRE_FEEDBACK}.
   */
  FEEDBACK = 'feedback',

  /**
   * This event is fired when the "stop streaming" button in the input field is clicked, or when you call
   * `messaging.stop()`. The chat doesn't wait for its handlers before it stops the turn.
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
 * Fires before the chat stores a completed assistant message: one from `addMessage`, the final chunk of a stream, or
 * an `upsertMessage` call that completes a message. The chat waits for each handler, in order.
 *
 * Handlers can change `data`, except its `id` and `request_id`. Changing either fails the call that delivered the
 * message with a `TypeError`. A handler that throws or rejects stops the message too: the chat logs the error once,
 * and the call rejects with it. Content that streamed in shows before this event, which fires when the message
 * completes.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventPreReceive extends BusEvent {
  type: BusEventType.PRE_RECEIVE;

  /**
   * The message the chat is about to store. Handlers can edit it, except its `id` and `request_id`. Changing
   * either fails the call that delivered the message with a `TypeError`.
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
 * Fires after the chat stores a completed assistant message. It's a notice: the chat calls every handler right
 * away and doesn't wait for a Promise one returns. A handler that throws is logged, and the other handlers still run.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventReceive extends BusEvent {
  type: BusEventType.RECEIVE;

  /**
   * The message as the chat stored it. It's frozen, and changing it changes nothing in the chat. To change a message
   * before it's stored, use {@link BusEventType.PRE_RECEIVE}. To change it later, call
   * {@link ChatInstanceMessaging.upsertMessage}.
   */
  data: MessageResponse;
}

/**
 * Fires when a send starts, before the chat does anything else: before the message shows, before the chat starts
 * loading, and before the message joins the send queue. The chat waits for each handler, in order. Overlapping sends
 * run their handlers in the order they were sent.
 *
 * Handlers can change `data`, the request that goes out, except its `id`. Changing the `id` fails the send with a
 * `TypeError`. The edited request is the one the chat uses from then on: the user's bubble, the stored message,
 * {@link BusEventType.CUSTOM_REQUEST_FOOTER_SLOT}, {@link BusEventType.SEND} and `customSendMessage` all get it. The
 * bubble shows only once the handlers accept, and draws the request as usual: `input.display_content` when it has
 * any, then `history.label`, then `input.text`. A message typed in the input carries `display_content`, so a handler
 * that changes only `input.text` changes what goes out but not the bubble. Edit `display_content` to change what a
 * typed message shows. A handler that throws or rejects stops the send: the chat logs the error once, and the send
 * rejects with it.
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

  /**
   * Set to `true` to stop the send. Nothing shows, the chat doesn't start loading or close the home screen, pending
   * structured data stays in the input, and `customSendMessage` isn't called. {@link BusEventType.SEND} doesn't fire,
   * and the send resolves. A canceled send clears the typed text; attachments stay. You can set this after an
   * `await`, such as after a check on your server.
   */
  cancel?: boolean;
}

/**
 * Fires when a message leaves the send queue, just before the chat calls `customSendMessage`. It's a notice: the
 * chat calls every handler right away and doesn't wait for a Promise one returns. A handler that throws is logged,
 * and the other handlers still run. The message still goes out.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventSend extends BusEvent {
  type: BusEventType.SEND;

  /**
   * The request that goes out, with any edits from {@link BusEventType.PRE_SEND}. It's frozen.
   */
  data: MessageRequest;

  /**
   * The source of the message being sent.
   */
  source: MessageSendSource;
}

/**
 * Fires before the chat shows a message from a human agent. The chat waits for each handler, in order. A handler
 * that throws or rejects keeps the message out: the chat logs the error once. For a message your service desk passed
 * to {@link ServiceDeskCallback.sendMessageToUser}, that call rejects with the value you threw. The chat's own status
 * messages report a change that still happens, so for them the error is only logged.
 *
 * When the agent ends the chat, no handler can stop the end. The chat waits at most 5 seconds in all for the
 * {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT} handlers and the handlers for the status message that says the agent
 * ended the chat. The time {@link ServiceDesk.endChat} takes comes out of what the message's handlers get, and the chat
 * waits at most 5 seconds for that call itself. If the message's handlers haven't settled when the time runs out, the
 * message shows as the chat wrote it, without their edits, and the chat ends.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentPreReceive extends BusEvent {
  type: BusEventType.HUMAN_AGENT_PRE_RECEIVE;

  /**
   * The message the chat is about to show. Handlers can edit it, except its `id`. Changing the `id` keeps the message
   * out, and `sendMessageToUser` rejects with a `TypeError`.
   */
  data: MessageResponse;

  /**
   * The profile of the agent who sent the message. Handlers can edit or replace it, and the message shows with the
   * result.
   */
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
 * Fires after the chat adds a message from a human agent. It's a notice: the chat calls every handler right away and
 * doesn't wait for a Promise one returns. A handler that throws is logged, and the other handlers still run.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentReceive extends BusEvent {
  type: BusEventType.HUMAN_AGENT_RECEIVE;

  /**
   * The message as the chat added it. It's frozen, and changing it changes nothing in the chat. To change a message
   * before it shows, use {@link BusEventType.HUMAN_AGENT_PRE_RECEIVE}.
   */
  data: MessageResponse;

  /**
   * The profile of the agent who sent the message, frozen.
   */
  responseUserProfile?: ResponseUserProfile;
}

/**
 * Fires before the chat shows the user's message and passes it to the service desk. The chat waits for each handler,
 * in order. A handler that throws or rejects stops the message, as a cancel does, and the chat logs the error once.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentPreSend extends BusEvent {
  type: BusEventType.HUMAN_AGENT_PRE_SEND;

  /**
   * The message the chat is about to send. Handlers can edit it, except its `id`. Changing the `id` stops the
   * message, and the chat logs a `TypeError`.
   */
  data: MessageRequest;

  /**
   * The files the user is sending with the message. They're frozen: a handler can read them, but not change them.
   */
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
 * Fires after the service desk accepts the user's message. It's a notice: the chat calls every handler right away and
 * doesn't wait for a Promise one returns. A handler that throws is logged, and the other handlers still run. The
 * message stays sent.
 *
 * @category Service desk
 * @category SDK
 */
export interface BusEventHumanAgentSend extends BusEvent {
  type: BusEventType.HUMAN_AGENT_SEND;

  /**
   * The message as the chat sent it. It's frozen, and changing it changes nothing in the chat. To change a message
   * before it's sent, use {@link BusEventType.HUMAN_AGENT_PRE_SEND}.
   */
  data: MessageRequest;

  /**
   * The files sent with the message, frozen.
   */
  files: FileUpload[];
}

/**
 * Fires before the chat changes the view, such as when the main window opens or closes. The chat waits for each
 * handler, in order, so a handler can run an animation before the view changes.
 *
 * Handlers can change `newViewState`, or set `cancel`. Everything else is read-only. A handler that throws or rejects
 * stops the change too: the view stays, the chat logs the error once, and {@link ChatInstance.changeView} rejects
 * with the value you threw.
 *
 * **Event Timing:**
 * 1. VIEW_PRE_CHANGE fires, and the chat waits for its handlers
 * 2. View state is updated in store
 * 3. VIEW_CHANGE fires, and the chat doesn't wait for its handlers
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
   * The reason the view is changing. Read-only.
   */
  reason: ViewChangeReason;

  /**
   * The view state before this change. It's frozen.
   */
  oldViewState: ViewState;

  /**
   * The new view state the chat is going to switch to. Edit it, or replace it with a new object, to change the view
   * the chat switches to.
   */
  newViewState: ViewState;

  /**
   * Set to `true` to cancel the view change. The view stays as it is, and
   * {@link BusEventType.VIEW_CHANGE} doesn't fire. {@link ChatInstance.changeView} resolves. You can set this after
   * an `await`.
   */
  cancel?: boolean;
}

/**
 * Fires after the chat changes the view. It's a notice: the chat calls every handler right away and doesn't wait for
 * a Promise one returns. A handler that throws is logged, and the other handlers still run. A handler can't change or
 * reverse the view. To change or cancel it, or to run work the chat must wait for, use
 * {@link BusEventType.VIEW_PRE_CHANGE}.
 *
 * **Event Timing:**
 * 1. VIEW_PRE_CHANGE fires, and the chat waits for its handlers
 * 2. View state is updated in store
 * 3. VIEW_CHANGE fires, and the chat doesn't wait for its handlers ← You are here
 *
 * **Use cases:**
 * - React to completed view changes
 * - Start follow-up animations
 *
 * @category Events
 */
export interface BusEventViewChange extends BusEvent {
  type: BusEventType.VIEW_CHANGE;

  /**
   * The reason the view changed.
   */
  reason: ViewChangeReason;

  /**
   * The view state from before the change.
   */
  oldViewState: ViewState;

  /**
   * The view state the chat switched to. It's frozen, and replacing it changes nothing in the chat.
   */
  newViewState: ViewState;
}

/**
 * Fires after a restart clears the conversation, before the chat loads the new one. It's a notice: the chat calls
 * every handler right away and doesn't wait for a Promise one returns, so the reload can start while a handler
 * still runs. Work that must finish before the reload belongs in {@link BusEventType.PRE_RESTART_CONVERSATION}.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventReset extends BusEvent {
  type: BusEventType.RESTART_CONVERSATION;
}

/**
 * Fires once the chat has loaded its history or sent its welcome request. It's a notice: the chat calls every
 * handler right away and doesn't wait for a Promise one returns. Sends don't wait for its handlers.
 *
 * @deprecated Removed in 2.0.0. To run code once the chat first renders, use
 * {@link ChatContainerProps.onAfterRender | onAfterRender}. For restored messages, listen for
 * {@link BusEventType.HISTORY_LOAD}. To know when loading ends, watch
 * {@link ChatState.status | status} through {@link ChatInstance.state}: it reads `loading` while the chat
 * loads history and the welcome. In 2.0.0, read the `isHistoryLoaded` state field instead.
 *
 * @category Events
 */
export interface BusEventChatReady extends BusEvent {
  type: BusEventType.CHAT_READY;
}

/**
 * Fires before a restart clears the conversation. The chat waits for each handler, in order. This is the last point at
 * which a handler can stop the restart: once every handler accepts, the restart runs to the end. A handler that
 * throws or rejects stops the restart: the chat logs the error once, and the restart call rejects with it.
 *
 * {@link ChatInstanceMessaging.clearConversation} doesn't fire this event.
 *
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
 * This is a read-only notice. The button item and message are frozen, so changing them changes nothing in the chat.
 * The chat doesn't wait for its handlers.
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
 * This is a read-only notice. The message and item are frozen, so changing them changes nothing in the chat. To
 * change the stored message, call {@link ChatInstanceMessaging.upsertMessage}. What you render into the slot still
 * shows. The chat doesn't wait for its handlers.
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
 * Fired for each chunk of a user_defined response that streams in.
 *
 * This is a read-only notice. The item and chunk are frozen copies, so changing them changes nothing in the chat or
 * in the chunk you passed. What you render into the slot still shows. The chat doesn't wait for its handlers.
 *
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
 * This is a read-only notice. The message and item are frozen, so changing them changes nothing in the chat. To
 * change the stored message, call {@link ChatInstanceMessaging.upsertMessage}. What you render into the slot still
 * shows. The chat doesn't wait for its handlers.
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
 * This is a read-only notice. The message is frozen, so changing it changes nothing in the chat. What you render
 * into the slot still shows. The chat doesn't wait for its handlers.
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
     * The message the bubble shows: the request after {@link BusEventType.PRE_SEND} handlers edited it, the same
     * request the chat stores and sends. This event fires once those handlers accept the send.
     */
    message: MessageRequest;
  };
}

/**
 * Fires before the chat adds messages restored from history, whether they come from
 * {@link PublicConfigMessaging.customLoadHistory} or {@link ChatInstanceMessaging.insertHistory}. The chat waits for
 * each handler, so a handler can `await` its own work first. Restored messages fire no
 * {@link BusEventType.PRE_RECEIVE} or {@link BusEventType.RECEIVE} events, so edit them here.
 *
 * The messages are copies. Edits to them show in the conversation, but never change the objects you passed in. A
 * handler that throws fails the load: `insertHistory` rejects with the thrown value, and a first load reports a
 * hydration error to {@link PublicConfig.onError}.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventHistoryPreLoad extends BusEvent {
  /**
   * The discriminating type of this event.
   */
  type: BusEventType.HISTORY_PRE_LOAD;

  /**
   * The restored messages, oldest first. You can edit each message's content. The list itself is frozen, so you
   * can't add, remove, or reorder messages. Changing a message's `id` fails the load with a `TypeError`.
   */
  messages: readonly Message[];

  /**
   * Set to `true` to add none of these messages. `insertHistory` resolves with nothing added, and
   * {@link BusEventType.HISTORY_LOAD} doesn't fire. On the chat's first load, the chat goes on as if no history came
   * back: it shows the home screen or sends the welcome request, as your config says. You can set this after an
   * `await`.
   */
  cancel?: boolean;
}

/**
 * Fires after the chat adds messages restored from history to the conversation, so
 * {@link ChatInstance.getState} already lists them. It doesn't fire when a
 * {@link BusEventType.HISTORY_PRE_LOAD} handler cancels the load.
 *
 * This is a read-only notice. The chat doesn't wait for its handlers. To change a restored message, edit it in
 * {@link BusEventType.HISTORY_PRE_LOAD}, or call {@link ChatInstanceMessaging.upsertMessage} afterward.
 *
 * @category Events
 * @category SDK
 */
export interface BusEventHistoryLoad extends BusEvent {
  /**
   * The discriminating type of this event.
   */
  type: BusEventType.HISTORY_LOAD;

  /**
   * The messages the chat added, oldest first. They are frozen, so changing them changes nothing in the chat.
   */
  messages: readonly Message[];
}

/**
 * Fired when `customPanels.getPanel().open()` or `customPanels.getPanel(PanelType.DEFAULT).open()` opens the closed
 * default custom panel. It runs before anything changes, so `customPanels.default.isOpen` still reads `false`. The
 * chat waits for each handler, and the call resolves only after they settle.
 *
 * A handler that throws or rejects stops the open as an error: the panel stays closed and `open()` rejects with the
 * value the handler threw. A restart or a clear while the handlers run stops the open as a cancel does. Opening a
 * panel that's already open changes its options and fires no events. Another
 * panel covering or uncovering the custom panel, such as the error panel, fires none of the `customPanel` events.
 *
 * @category Events
 */
export interface BusEventCustomPanelPreOpen extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_PRE_OPEN;

  /**
   * Set to `true` to keep the panel closed. Its options don't change, {@link BusEventType.CUSTOM_PANEL_OPEN}
   * doesn't fire, and `open()` resolves with no error. You can set this after an `await`.
   */
  cancel?: boolean;
}

/**
 * Fired after the default custom panel opens, when `customPanels.default.isOpen` reads `true`. It waits for the
 * panel's open transition to end. With no transition to run, it fires as soon as the panel opens: while the chat
 * window is closed, with `disableAnimation`, or while another panel covers the custom panel.
 *
 * The chat doesn't wait for its handlers. A handler that throws or rejects is logged.
 *
 * @category Events
 */
export interface BusEventCustomPanelOpen extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_OPEN;
}

/**
 * Fired when `close()` or the panel's back button closes the open default custom panel. It runs before anything
 * changes, so `customPanels.default.isOpen` still reads `true`. The chat waits for each handler.
 *
 * A handler that throws or rejects stops the close as an error: the panel stays open and `close()` rejects with the
 * value the handler threw.
 *
 * A restart or a clear closes an open panel as cleanup the chat must finish. This event still fires first, but
 * `cancel` is ignored and the chat waits at most 5 seconds for all its handlers. Destroying the chat fires neither
 * close event.
 *
 * @category Events
 */
export interface BusEventCustomPanelPreClose extends BusEvent {
  type: BusEventType.CUSTOM_PANEL_PRE_CLOSE;

  /**
   * Set to `true` to keep the panel open with its options. {@link BusEventType.CUSTOM_PANEL_CLOSE} doesn't fire,
   * and `close()` resolves with no error. You can set this after an `await`. A restart or a clear ignores it.
   */
  cancel?: boolean;
}

/**
 * Fired after the default custom panel closes, when `customPanels.default.isOpen` reads `false`. It waits for the
 * panel's close transition to end. With no transition to run, it fires as soon as the panel closes: while the chat
 * window is closed, with `disableAnimation`, or while another panel covers the custom panel. The panel's options
 * go back to their defaults at the same time.
 *
 * A restart or a clear fires it too, after it closes the panel. So does `clearConversation`, which fires no restart
 * events. The chat doesn't wait for its handlers. A handler that throws or rejects is logged.
 *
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
 * Fires before the history panel opens, on every layout: from a call to
 * `customPanels.getPanel(PanelType.HISTORY).open()`, and from the "View chats" item in the mobile header menu, which
 * makes that call. The chat waits for each handler, in order, and opens the panel only once they all accept.
 *
 * Without `history.startClosed`, the panel also shows by itself when the chat is wide enough for the sidebar. That
 * follows the layout, not an open, so this event doesn't fire for it.
 *
 * A handler that throws or rejects keeps the panel closed: the chat logs the error once, and `open()` rejects with
 * the value you threw. With `history.isOn` off, or with the panel already open, `open()` does nothing and this event doesn't fire. If the panel
 * closes, another open starts, or history turns off while the handlers run, that open is dropped: `open()` resolves
 * and the panel is left as it is.
 *
 * @category Events
 */
export interface BusEventHistoryPanelPreOpen extends BusEvent {
  type: BusEventType.HISTORY_PANEL_PRE_OPEN;

  /**
   * Set to `true` to keep the history panel closed. `open()` resolves. You can set this after an `await`.
   */
  cancel?: boolean;
}

/**
 * Fired when the workspace panel's `open()` runs, before anything changes. `data` holds the ID and data the open
 * proposes, and the chat stores them only once every handler accepts. If a workspace is already open, it stays open
 * through this event, and closes afterward with its own `workspace:pre:close`.
 *
 * The chat waits for each handler. A handler that throws or rejects stops the open as an error: nothing changes, and
 * `open()` rejects with the value the handler threw.
 *
 * Every field of `data` is frozen. A handler can't change the workspace's ID, data, or message through this event,
 * and an attempt to throws a `TypeError` in strict-mode code. To change the message, call
 * {@link ChatInstanceMessaging.upsertMessage} with `messageID`.
 *
 * @category Events
 */
export interface BusEventWorkspacePreOpen extends BusEvent {
  type: BusEventType.WORKSPACE_PRE_OPEN;

  /**
   * Set to `true` to stop the open. Nothing is stored, an open workspace stays open, {@link BusEventType.WORKSPACE_OPEN}
   * doesn't fire, and `open()` resolves with no error. You can set this after an `await`.
   */
  cancel?: boolean;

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
 * Fired after a workspace opens, with the ID and data the chat stored. The chat doesn't wait for its handlers, and
 * `open()` can resolve before they settle. A handler that throws or rejects is logged.
 *
 * Every field of `data` is frozen. A handler can't change the workspace's ID, data, or message through this event,
 * and an attempt to throws a `TypeError` in strict-mode code. To change the message, call
 * {@link ChatInstanceMessaging.upsertMessage} with `messageID`.
 *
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
 * Fired when an open workspace closes through the workspace panel's `close()`, or because another workspace opens,
 * before anything changes. `data` holds the ID and data the workspace has now.
 *
 * The chat waits for each handler. A handler that throws or rejects stops the close as an error: the workspace stays
 * open, and the call that closed it rejects with the value the handler threw.
 *
 * Every field of `data` is frozen. A handler can't change the workspace's ID, data, or message through this event,
 * and an attempt to throws a `TypeError` in strict-mode code. To change the message, call
 * {@link ChatInstanceMessaging.upsertMessage} with `messageID`.
 *
 * @category Events
 */
export interface BusEventWorkspacePreClose extends BusEvent {
  type: BusEventType.WORKSPACE_PRE_CLOSE;

  /**
   * Set to `true` to keep the workspace open with its ID and data. {@link BusEventType.WORKSPACE_CLOSE} doesn't fire,
   * and `close()` resolves with no error. When another workspace's open closed it, that open stops too, and resolves
   * with nothing changed. You can set this after an `await`.
   */
  cancel?: boolean;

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
 * Fired after a workspace closes, with the ID and data it had. The chat doesn't wait for its handlers. A handler
 * that throws or rejects is logged.
 *
 * Every field of `data` is frozen. A handler can't change the workspace's ID, data, or message through this event,
 * and an attempt to throws a `TypeError` in strict-mode code. To change the message, call
 * {@link ChatInstanceMessaging.upsertMessage} with `messageID`.
 *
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
 * "Request agent" button, or your code starts a conversation, and before any attempt is made to communicate with the
 * service desk. The chat waits for each handler, in order.
 *
 * A handler that throws or rejects stops the start as an error. The chat logs the error once, shows its connecting
 * error, and fires {@link BusEventType.HUMAN_AGENT_END_CHAT} with `requestCancelled` set. A start from
 * {@link ChatInstanceServiceDeskActions.startConversation} rejects with the value you threw.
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
   * The message that was used to trigger the connection to the agent. It's a frozen copy: a handler can read it, but
   * not change it.
   */
  message: MessageResponse;

  /**
   * Set to `true` to cancel the start. The chat doesn't contact the service desk, and it fires
   * {@link BusEventType.HUMAN_AGENT_END_CHAT} with `requestCancelled` set. This is the one canceled pre event that
   * still fires its post event. A start from {@link ChatInstanceServiceDeskActions.startConversation} resolves. You
   * can set this after an `await`.
   */
  cancel?: boolean;

  /**
   * Some arbitrary payload of data that will be passed to the service desk when a chat is started.
   * When {@link ChatInstanceServiceDeskActions.startConversation} passes a `payload`, the event
   * arrives with it set, and a listener can replace it.
   */
  preStartChatPayload?: TPayloadType;
}

/**
 * This event is fired before a chat with an agent is ended. This occurs after the user has selected "Yes" from the
 * confirmation modal, or when your code calls {@link ChatInstanceServiceDeskActions.endConversation}. The chat waits
 * for each handler, in order. A handler that throws or rejects keeps the chat going: the chat logs the error once,
 * and `endConversation` rejects with the value you threw.
 *
 * The chat also fires it when it must end the chat: when the agent ends it, on a restart, and when the chat is
 * destroyed. Then no handler can stop the end. `cancel` is ignored, a handler that throws is only logged, and the chat
 * waits at most 5 seconds for all the handlers together. A payload set after that isn't used. When the agent ends the
 * chat, the same 5 seconds also cover the {@link BusEventType.HUMAN_AGENT_PRE_RECEIVE} handlers for the message that
 * says so.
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
   * Set to `true` to keep the agent chat going, when the user or your code ends it. The chat doesn't end it or call
   * {@link ServiceDesk.endChat}, and {@link BusEventType.HUMAN_AGENT_END_CHAT} doesn't fire. A call to
   * {@link ChatInstanceServiceDeskActions.endConversation} resolves. You can set this after an `await`.
   *
   * The chat ignores it when the agent ends the chat, on a restart, and when the chat is destroyed.
   */
  cancel?: boolean;
}

/**
 * This event is fired after a chat with an agent has ended. This is fired after {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT} but
 * can be fired both from the user leaving the chat or the agent ending the chat. It's a notice: the chat calls every
 * handler right away and doesn't wait for a Promise one returns. A handler that throws is logged, and the other
 * handlers still run.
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
   * starting the chat. This means the start never fully started. It's `true` when a
   * {@link BusEventType.HUMAN_AGENT_PRE_START_CHAT} handler cancels the start or throws.
   */
  requestCancelled: boolean;
}

/**
 * This event is fired after Carbon AI Chat calls "areAnyAgentsOnline" for a service desk. It will report the value returned
 * from that call. This is particularly useful if some custom code wants to take action if no agents are online. It's a
 * notice: the chat calls every handler right away and doesn't wait for a Promise one returns.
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
 * Fires before a feedback interaction takes effect, so a handler can change what the chat saves or stop the
 * interaction. It fires when the user submits feedback, from a feedback button or from the details popup, and when a
 * feedback button opens the details popup. Closing the popup fires only {@link BusEventType.FEEDBACK}, so a handler
 * can't keep the popup open.
 *
 * The chat waits for each handler before the controls change, so keep handlers fast. While handlers run, the chat
 * ignores further feedback clicks on that message, and a close of the details popup ends the interaction without
 * saving it. Only `text`, `categories`, and `cancel` can be changed. The other fields are read-only: assigning one throws a `TypeError` in strict-mode code,
 * such as a module, and changes nothing. A handler that throws stops the interaction, as `cancel` does, and the chat
 * logs the error.
 *
 * @category Events
 */
export interface BusEventPreFeedback extends BusEvent {
  /**
   * The discriminating type of this event.
   */
  type: BusEventType.PRE_FEEDBACK;

  /**
   * The message item the feedback is for. Read-only.
   */
  readonly messageItem: GenericItem;

  /**
   * The message the feedback is for. Read-only.
   */
  readonly message: MessageResponse;

  /**
   * Whether the user picked the positive or the negative feedback button. Read-only.
   */
  readonly isPositive: boolean;

  /**
   * What the user did: {@link FeedbackInteractionType.SUBMITTED} or {@link FeedbackInteractionType.DETAILS_OPENED}.
   * Read-only.
   */
  readonly interactionType: FeedbackInteractionType;

  /**
   * The text the user entered in the details popup, if it shows a text field. You can change it; the chat saves the
   * value this event holds after the last handler. Only a submission saves it.
   */
  text?: string;

  /**
   * The categories the user picked in the details popup, if it shows any. You can change them; the chat saves the
   * value this event holds after the last handler. Only a submission saves them.
   */
  categories?: string[];

  /**
   * Set to `true` to stop the interaction. The chat saves nothing, the feedback buttons and the details popup stay as
   * they were, and {@link BusEventType.FEEDBACK} doesn't fire. You can set this after an `await`.
   */
  cancel?: boolean;
}

/**
 * This event is fired when the user interacts with the feedback controls on a message. This includes both the feedback
 * buttons (thumbs up/down) as well as the details popup where the user can submit additional information.
 *
 * This is a read-only notice. It fires after the interaction takes effect, and its values are frozen, so changing
 * them doesn't change the saved feedback. To change the saved `text` or `categories`, or to stop the interaction,
 * use {@link BusEventType.PRE_FEEDBACK}. The chat doesn't wait for its handlers.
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
   * When submitting feedback details, this is the text the chat saved: what the user entered into the text field (if
   * visible), as a {@link BusEventType.PRE_FEEDBACK} handler left it.
   */
  text?: string;

  /**
   * When submitting feedback details, this is the list of categories the chat saved: what the user selected (if
   * visible), as a {@link BusEventType.PRE_FEEDBACK} handler left it.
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
