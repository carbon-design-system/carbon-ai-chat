/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { BusEvent, BusEventType } from '../events/eventBusTypes';
import type { ChatUIInstance } from './ChatInstance';

/**
 * This is a subset of the public interface that is managed by the event bus that is used for registering and
 * unregistering event listeners on the bus.
 *
 * If a handler throws or its promise rejects, the chat skips the later handlers for that event. When your call fired
 * the event, such as {@link ChatUIInstance.changeView}, that call rejects with the error. When the user fired it, such
 * as by pressing the stop button or a feedback button, no call of yours rejects. The chat logs the error to the console
 * and carries on, so catch the error in the handler if you need it.
 * {@link BusEventType.STATE_CHANGE} is the exception: the chat logs the error and still runs the other handlers.
 *
 * @typeParam I The instance each handler receives. Defaults to {@link ChatUIInstance}.
 * @typeParam E The event types a handler can register for. Defaults to every {@link BusEventType}.
 * @category Instance
 * @category SDK
 */
export interface EventBus<
  I = ChatUIInstance,
  E extends BusEventType = BusEventType,
> {
  /**
   * Adds the given event handler as a listener for events of the given type.
   *
   * @param handlers The handler or handlers along with the event type to start listening for events.
   * @returns The instance for method chaining.
   *
   * @example Listen for received messages, chaining a second subscription
   * ```ts
   * import {
   *   BusEventType,
   *   type BusEventReceive,
   *   type BusEventViewChange,
   * } from "@carbon/ai-chat";
   *
   * instance
   *   .on({
   *     type: BusEventType.RECEIVE,
   *     handler: (event) => console.log((event as BusEventReceive).data),
   *   })
   *   .on({
   *     type: BusEventType.VIEW_CHANGE,
   *     handler: (event) => console.log((event as BusEventViewChange).newViewState),
   *   });
   * ```
   */
  on: (
    handlers: EventBusSubscription<I, E> | EventBusSubscription<I, E>[]
  ) => EventBus<I, E>;

  /**
   * Removes an event listener that was previously added via {@link on} or {@link once}.
   *
   * @param handlers The handler or handlers along with the event type to stop listening for events.
   * @returns The instance for method chaining.
   *
   * @example Remove a previously registered handler
   * ```ts
   * import { BusEventType, type BusEvent, type BusEventReceive } from "@carbon/ai-chat";
   *
   * // off requires the same handler reference passed to on.
   * const onReceive = (event: BusEvent) =>
   *   console.log((event as BusEventReceive).data);
   * instance.on({ type: BusEventType.RECEIVE, handler: onReceive });
   * instance.off({ type: BusEventType.RECEIVE, handler: onReceive });
   * ```
   */
  off: (
    handlers: EventBusSubscription<I, E> | EventBusSubscription<I, E>[]
  ) => EventBus<I, E>;

  /**
   * Adds the given event handler as a listener for events of the given type. After the first event is handled, this
   * handler will automatically be removed.
   *
   * @param handlers The handler or handlers along with the event type to start listening for an event.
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
  once: (
    handlers: EventBusSubscription<I, E> | EventBusSubscription<I, E>[]
  ) => EventBus<I, E>;
}

/**
 * The type of handler for event bus events. This function may return a Promise in which case, the bus will await
 * the result and the loop will block until the Promise is resolved.
 *
 * An event fired while another event of the same type is still running waits until every handler for the earlier
 * one has settled, so events of one type reach your handlers in the order they were fired. A handler must therefore
 * not wait on a chat call that fires its own event type again, such as awaiting
 * {@link ChatUIInstanceMessaging.addMessage} inside a {@link BusEventType.RECEIVE} handler. After 10 seconds the chat
 * rejects that inner call and skips its handlers.
 *
 * @typeParam T The event this handler receives.
 * @typeParam I The instance this handler receives. Defaults to {@link ChatUIInstance}; handlers registered
 * on a conversation with no interface receive that conversation, without the interface members.
 * @category Instance
 * @category SDK
 */
export type EventBusHandler<
  T extends BusEvent = BusEvent,
  I = ChatUIInstance,
> = (event: T, instance: I) => unknown;

/**
 * The type of the object that is passed to the event bus functions (e.g. "on") when registering a handler.
 *
 * @typeParam I The instance the handler receives. Defaults to {@link ChatUIInstance}.
 * @typeParam E The event types the handler can register for. Defaults to every {@link BusEventType}.
 * @category Instance
 * @category SDK
 */
export interface EventBusSubscription<
  I = ChatUIInstance,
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
