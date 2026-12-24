/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { BusEventType, ChatSDKEventMap } from '../events/eventBusTypes';
import type { ChatSDKInstanceMessaging } from '../config/ChatSDKInstanceMessaging';
import type { ChatInstanceServiceDeskActions } from './ChatInstanceServiceDeskActions';
import type { EventBusHandler, TypeAndHandler } from './EventHandlers';
import type { ChatStateAccess } from './ChatSDKState';

/**
 * The 18 events a conversation fires with no interface, and the only ones its instance's `on`
 * accepts. {@link ChatInstance} accepts every {@link BusEventType}, so the interface events stay
 * available to a prebuilt chat.
 *
 * {@link BusEventType.CHUNK_USER_DEFINED_RESPONSE} is not here, because it fires only from
 * {@link ChatInstanceMessaging.addMessageChunk}. {@link BusEventType.USER_DEFINED_RESPONSE} is here,
 * because {@link ChatInstanceMessaging.upsertMessage} fires it for a user-defined item.
 * {@link BusEventType.CHAT_READY} is not here, because a conversation with no interface is ready
 * when it is handed to you.
 *
 * @category SDK
 */
export type ChatSDKEventType =
  // Messages
  | BusEventType.PRE_SEND
  | BusEventType.SEND
  | BusEventType.PRE_RECEIVE
  | BusEventType.RECEIVE
  | BusEventType.USER_DEFINED_RESPONSE
  | BusEventType.STOP_STREAMING
  // Lifecycle
  | BusEventType.HISTORY_BEGIN
  | BusEventType.HISTORY_END
  | BusEventType.PRE_RESTART_CONVERSATION
  | BusEventType.RESTART_CONVERSATION
  // Human agents
  | BusEventType.HUMAN_AGENT_PRE_RECEIVE
  | BusEventType.HUMAN_AGENT_RECEIVE
  | BusEventType.HUMAN_AGENT_PRE_SEND
  | BusEventType.HUMAN_AGENT_SEND
  | BusEventType.HUMAN_AGENT_PRE_START_CHAT
  | BusEventType.HUMAN_AGENT_PRE_END_CHAT
  | BusEventType.HUMAN_AGENT_END_CHAT
  | BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE;

/**
 * The handler or handlers passed to `on`, `off`, and `once` on the instance of a conversation with
 * no interface. Each handler registers for one of the conversation events and receives that
 * instance.
 *
 * @category SDK
 */
export type ChatSDKHandlers =
  | TypeAndHandler<ChatSDKInstance, ChatSDKEventType>
  | TypeAndHandler<ChatSDKInstance, ChatSDKEventType>[];

/**
 * A handler and the one conversation event it listens for, as passed to
 * {@link ChatSDKInstance.on | on} on the instance of a conversation with no interface. The handler
 * receives that event's payload, as listed in {@link ChatSDKEventMap}, and that instance. To pass
 * several subscriptions in one array, use {@link ChatSDKHandlers}.
 *
 * @typeParam K The conversation event this handler listens for.
 * @category SDK
 */
export interface ChatSDKEventSubscription<K extends ChatSDKEventType> {
  /**
   * The type of event this handler is for.
   */
  type: K;

  /**
   * The handler for events of this type. It receives the payload of this event type.
   */
  handler: EventBusHandler<ChatSDKEventMap[K], ChatSDKInstance>;
}

/**
 * A conversation with no interface members: messaging, human agent actions, state, and conversation
 * events. {@link ChatInstance} extends it, so a prebuilt chat has all of this too.
 *
 * Code written against this type works with any chat, because it uses no view, panel, input, or
 * focus member.
 *
 * @category SDK
 */
export interface ChatSDKInstance {
  /**
   * Messaging actions for the conversation.
   */
  messaging: ChatSDKInstanceMessaging;

  /**
   * Actions that are related to a service desk integration.
   */
  serviceDesk: ChatInstanceServiceDeskActions;

  /**
   * Reads and observes immutable state snapshots of the conversation.
   */
  readonly state: ChatStateAccess;

  /**
   * Adds the given event handler as a listener for events of the given type. Only conversation
   * events are accepted; see {@link ChatSDKEventType | the conversation events}.
   *
   * A handler passed for one event type receives that event's payload, as listed in
   * {@link ChatSDKEventMap}, so it reads the fields without a cast. A handler in an array receives
   * {@link BusEvent}. To get each payload type, call `on` once per event; the calls chain.
   *
   * @param handlers One handler with the event type it listens for, or an array of them.
   * @returns The instance for method chaining.
   *
   * @example Listen for received messages
   * ```ts
   * import { BusEventType } from "@carbon/ai-chat";
   *
   * instance.on({
   *   type: BusEventType.RECEIVE,
   *   // event is a BusEventReceive.
   *   handler: (event) => console.log(event.data.id),
   * });
   * ```
   */
  on<K extends ChatSDKEventType>(
    handlers:
      | ChatSDKEventSubscription<K>
      | TypeAndHandler<ChatSDKInstance, ChatSDKEventType>[]
  ): this;

  /**
   * Removes an event listener that was previously added via {@link ChatSDKInstance.on | on} or
   * {@link ChatSDKInstance.once | once}.
   *
   * @param handlers One handler with the event type it was added for, or an array of them.
   * @returns The instance for method chaining.
   *
   * @example Remove a previously registered handler
   * ```ts
   * import { BusEventType, type BusEventReceive } from "@carbon/ai-chat";
   *
   * // off requires the same handler reference passed to on.
   * const onReceive = (event: BusEventReceive) => console.log(event.data.id);
   * instance.on({ type: BusEventType.RECEIVE, handler: onReceive });
   * instance.off({ type: BusEventType.RECEIVE, handler: onReceive });
   * ```
   */
  off<K extends ChatSDKEventType>(
    handlers:
      | ChatSDKEventSubscription<K>
      | TypeAndHandler<ChatSDKInstance, ChatSDKEventType>[]
  ): this;

  /**
   * Adds the given event handler as a listener for events of the given type. After the first event is
   * handled, this handler is removed.
   *
   * A handler passed for one event type receives that event's payload, as listed in
   * {@link ChatSDKEventMap}. A handler in an array receives {@link BusEvent}.
   *
   * @param handlers One handler with the event type it listens for, or an array of them.
   * @returns The instance for method chaining.
   *
   * @example Run a handler only for the first restart
   * ```ts
   * import { BusEventType } from "@carbon/ai-chat";
   *
   * instance.once({
   *   type: BusEventType.RESTART_CONVERSATION,
   *   handler: () => console.log("conversation restarted"),
   * });
   * ```
   */
  once<K extends ChatSDKEventType>(
    handlers:
      | ChatSDKEventSubscription<K>
      | TypeAndHandler<ChatSDKInstance, ChatSDKEventType>[]
  ): this;
}
