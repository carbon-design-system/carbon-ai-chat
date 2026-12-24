/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { BusEvent, BusEventMap, BusEventType } from '../events/eventBusTypes';
import type { ChatInstance } from './ChatInstance';

/**
 * This is a subset of the public interface that is managed by the event bus that is used for registering and
 * unregistering event listeners on the bus.
 *
 * The chat fires two kinds of events, and handles your handlers differently for each.
 *
 * A pre event, such as {@link BusEventType.PRE_RECEIVE}, has `pre:` in its name and fires before the chat acts. The
 * chat calls its handlers one at a time and waits for each, including any Promise it returns. To stop the action,
 * set `cancel` to `true` on the event. The chat reads `cancel` after the last handler settles, so you can set it
 * after an `await`. A canceled action fires none of its later events unless that event's docs say so, and the call
 * that started it resolves. If a handler throws or its Promise rejects, the chat skips the later handlers, stops the
 * action, and logs the error. The call that started it, such as {@link ChatInstance.changeView}, rejects with the
 * value you threw.
 *
 * Every other event is a notice, such as {@link BusEventType.FEEDBACK}. It tells you about something that already
 * happened. The chat calls every handler right away, in the order you added them, and never waits for a Promise one
 * returns. So a notice can't stop or delay the chat. If a handler throws or its Promise rejects, the chat logs the
 * error and still calls the others. Catch the error in the handler if you need it.
 *
 * Some cleanup can't be stopped, such as ending an agent chat when the chat is destroyed. A pre event fired during
 * that cleanup still calls its handlers, so they can set its payload. But the chat ignores `cancel` and waits at most
 * 5 seconds for all of them.
 *
 * {@link BusEventType.STATE_CHANGE} is a notice too: the chat logs a handler's error and still runs the other handlers.
 *
 * @category Instance
 */
export interface EventHandlers {
  /**
   * Adds the given event handler as a listener for events of the given type.
   *
   * A handler passed for one event type receives that event's payload, as listed in {@link BusEventMap}, so
   * it reads the fields without a cast. A handler in an array receives {@link BusEvent}, whatever its type.
   * To get each payload type, call `on` once per event; the calls chain.
   *
   * @param handlers One handler with the event type it listens for, or an array of them.
   * @returns The instance for method chaining.
   *
   * @example Listen for received messages, chaining a second subscription
   * ```ts
   * import { BusEventType } from "@carbon/ai-chat";
   *
   * instance
   *   .on({
   *     type: BusEventType.RECEIVE,
   *     // event is a BusEventReceive.
   *     handler: (event) => console.log(event.data),
   *   })
   *   .on({
   *     type: BusEventType.VIEW_CHANGE,
   *     // event is a BusEventViewChange.
   *     handler: (event) => console.log(event.newViewState),
   *   });
   * ```
   */
  on<K extends BusEventType>(
    handlers: EventSubscription<K> | TypeAndHandler[]
  ): EventHandlers;

  /**
   * Removes an event listener that was previously added via {@link on} or {@link once}.
   *
   * @param handlers One handler with the event type it was added for, or an array of them.
   * @returns The instance for method chaining.
   *
   * @example Remove a previously registered handler
   * ```ts
   * import {
   *   BusEventType,
   *   type BusEventReceive,
   *   type EventBusHandler,
   * } from "@carbon/ai-chat";
   *
   * // off requires the same handler reference passed to on.
   * const onReceive: EventBusHandler<BusEventReceive> = (event) =>
   *   console.log(event.data);
   * instance.on({ type: BusEventType.RECEIVE, handler: onReceive });
   * instance.off({ type: BusEventType.RECEIVE, handler: onReceive });
   * ```
   */
  off<K extends BusEventType>(
    handlers: EventSubscription<K> | TypeAndHandler[]
  ): EventHandlers;

  /**
   * Adds the given event handler as a listener for events of the given type. After the first event is handled, this
   * handler will automatically be removed.
   *
   * A handler passed for one event type receives that event's payload, as listed in {@link BusEventMap}. A handler
   * in an array receives {@link BusEvent}.
   *
   * @param handlers One handler with the event type it listens for, or an array of them.
   * @returns The instance for method chaining.
   *
   * @example Run a handler only on the first chat-ready event
   * ```ts
   * import { BusEventType } from "@carbon/ai-chat";
   *
   * instance.once({
   *   type: BusEventType.CHAT_READY,
   *   handler: () => console.log("chat is ready"),
   * });
   * ```
   */
  once<K extends BusEventType>(
    handlers: EventSubscription<K> | TypeAndHandler[]
  ): EventHandlers;
}

/**
 * The type of handler for event bus events. It may return a Promise. For a pre event, the chat waits for that Promise
 * before it calls the next handler. For a notice, it doesn't wait.
 *
 * A pre event fired while another pre event of the same type is still running waits until every handler for the
 * earlier one has settled, so pre events of one type reach your handlers in the order they were fired. A pre event
 * handler must therefore not wait on a chat call that fires its own event type again, such as awaiting
 * {@link ChatInstanceMessaging.addMessage} inside a {@link BusEventType.PRE_RECEIVE} handler. After 10 seconds the
 * chat rejects that inner call and skips its handlers. The next pre event of that type then no longer waits for the
 * one that is stuck.
 *
 * @typeParam T The event this handler receives.
 * @typeParam I The instance this handler receives. Defaults to {@link ChatInstance}; handlers registered
 * on a conversation with no interface receive that conversation, without the interface members.
 * @category Instance
 * @category SDK
 */
export type EventBusHandler<T extends BusEvent = BusEvent, I = ChatInstance> = (
  event: T,
  instance: I
) => unknown;

/**
 * The type of the object that is passed to the event bus functions (e.g. "on") when registering a handler.
 *
 * @typeParam I The instance the handler receives. Defaults to {@link ChatInstance}.
 * @typeParam E The event types the handler can register for. Defaults to every {@link BusEventType}.
 * @category Instance
 * @category SDK
 */
export interface TypeAndHandler<
  I = ChatInstance,
  E extends BusEventType = BusEventType,
> {
  /**
   * The type of event this handler is for.
   */
  type: E;

  /**
   * The handler for events of this type.
   */
  handler: EventBusHandler<BusEvent, I>;
}

/**
 * A handler and the one event type it listens for, as passed to {@link ChatInstance.on}. The handler receives
 * that event's payload, as listed in {@link BusEventMap}, so it reads the fields without a cast. To pass several
 * subscriptions in one array, use {@link TypeAndHandler}.
 *
 * @typeParam K The event type this handler listens for.
 * @typeParam I The instance this handler receives. Defaults to {@link ChatInstance}.
 * @category Instance
 */
export interface EventSubscription<K extends BusEventType, I = ChatInstance> {
  /**
   * The type of event this handler is for.
   */
  type: K;

  /**
   * The handler for events of this type. It receives the payload of this event type.
   */
  handler: EventBusHandler<BusEventMap[K], I>;
}
