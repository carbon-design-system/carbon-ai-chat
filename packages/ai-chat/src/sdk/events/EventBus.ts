/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * This is our event bus. It takes subscriptions to events and attaches handlers that are called when
 * the event is fired.
 */

import cloneDeep from 'lodash-es/cloneDeep.js';

import { BusEvent, BusEventType } from '../../types/events/eventBusTypes';
import { asArray, asyncForEach } from '../utils/lang/arrayUtils';
import {
  consoleError,
  consoleLog,
  consoleWarn,
  debugLog,
  isEnableDebugLog,
} from '../utils/miscUtils';
import {
  ResolvablePromise,
  resolvablePromise,
} from '../utils/resolvablePromise';
import { ChatInstance } from '../../types/instance/ChatInstance';
import {
  EventBusHandler,
  TypeAndHandler,
} from '../../types/instance/EventHandlers';

const HANDLER_NOT_FUNCTION = 'The event handler is not a function.';

/**
 * How long a fire may wait behind an earlier fire of the same type before the bus gives up on it. A handler that
 * waits on a chat call firing its own type never lets the earlier fire finish, and this turns that deadlock back into
 * a rejected call.
 */
const QUEUED_FIRE_TIMEOUT_MS = 10_000;

/**
 * How long required cleanup, such as destroy, waits for all the handlers of one event before it goes on without them.
 */
const REQUIRED_CLEANUP_TIMEOUT_MS = 5_000;

/** What a gate's pre event decided: go ahead, stop by choice, or stop because a handler failed. */
type GateOutcome =
  | { kind: 'accepted' }
  | { kind: 'canceled' }
  | { kind: 'failed'; error: unknown };

/** How an event fired during required cleanup ended. Cleanup goes on after each of them. */
type CleanupOutcome = 'settled' | 'failed' | 'timedOut';

/**
 * Marks the cleanup timer winning its race. A private value, so nothing a handler rejects with can look like it.
 */
const CLEANUP_TIMED_OUT = Symbol('cleanupTimedOut');

const noop = () => {
  /* intentionally empty */
};

/**
 * The `REQUIRED_CLEANUP_TIMEOUT_MS` one cleanup gives handlers. A cleanup that waits on other handlers before it
 * fires its own passes the same one to {@link EventBus.gateForCleanup}, so the two waits share it.
 */
interface CleanupBudget {
  /** Resolves when the time is up. */
  readonly spent: Promise<void>;
  /** True once the time is up. */
  isSpent(): boolean;
  /** Stops the timer. */
  stop(): void;
}

/** Starts a {@link CleanupBudget}. */
function startCleanupBudget(): CleanupBudget {
  let timer: ReturnType<typeof setTimeout>;
  let spentNow = false;
  const spent = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      spentNow = true;
      resolve();
    }, REQUIRED_CLEANUP_TIMEOUT_MS);
  });
  return {
    spent,
    isSpent: () => spentNow,
    stop: () => clearTimeout(timer),
  };
}

/**
 * A {@link CleanupBudget} for work that may take any time until a cleanup waits on it. It runs out only when a budget
 * passed to `limitTo` does.
 */
interface OpenCleanupBudget extends CleanupBudget {
  /** Holds the work to the time `budget` has left. */
  limitTo(budget: CleanupBudget): void;
}

/** Creates an {@link OpenCleanupBudget} with no limit yet. It has no timer of its own. */
function createOpenCleanupBudget(): OpenCleanupBudget {
  let spentNow = false;
  let spend: () => void;
  const spent = new Promise<void>((resolve) => {
    spend = () => {
      spentNow = true;
      resolve();
    };
  });
  return {
    spent,
    isSpent: () => spentNow,
    stop: noop,
    limitTo: (budget) => {
      budget.spent.then(spend);
    },
  };
}

interface QueuedFire {
  /** Settles, never rejecting, once this fire is over. */
  done: Promise<void>;
}

class EventBus {
  /**
   * This is a map of all the event handlers by type with the map key being the type of event (e.g. "send").
   */
  private handlersByType: Map<string, EventBusHandler[]> = new Map();

  /** Handlers the chat registered for itself through {@link onInternal}. */
  private internalHandlers: WeakSet<EventBusHandler> = new WeakSet();

  /**
   * The function given to {@link once} for each wrapper it registers, so {@link off} can find the wrapper from that
   * function.
   */
  private onceHandlerSources: WeakMap<EventBusHandler, EventBusHandler> =
    new WeakMap();

  /**
   * The latest fire of each event type that has not finished yet. A new fire of a type listed here waits for this one
   * before its handlers start, so overlapping fires of one type run in call order. Fires of different types never
   * wait on each other. A fire sets its entry before its handlers start, so a same-type fire made synchronously from
   * inside a handler waits too. A fire that timed out stops tracking the one it waited on.
   */
  private queuedFireByType: Map<BusEventType, QueuedFire> = new Map();

  /**
   * This is the Promise used by the {@link waitForEmpty} function.
   */
  private waitForEmptyPromise: ResolvablePromise;

  /**
   * The current number of async events that are currently running.
   */
  private eventsRunningCount = 0;

  /**
   * Fires the given event and notifies all listeners for this event type, in the order they were registered.
   *
   * If an earlier fire of the same type is still running, this one waits for it to settle before its handlers
   * start, so overlapping fires of one type run in the order they were called. A fire that waits longer than
   * `QUEUED_FIRE_TIMEOUT_MS` rejects without running its handlers.
   *
   * @param busEvent A single event.
   * @param instance The current instance of the Carbon AI Chat that is passed to the event handlers
   * @param isCurrent Reports whether the event is still wanted. Read once, when its turn comes, before any handler.
   * @param abandoned Resolves if the caller stops waiting. A fire whose handlers have started then stops holding up
   *   later fires of its type and calls none of its handlers after the one running. One still in the queue keeps its
   *   place, so the later fires stay in order.
   */
  async fire<T extends BusEvent>(
    busEvent: T,
    instance: ChatInstance,
    isCurrent?: () => boolean,
    abandoned?: Promise<unknown>
  ) {
    logEvent('Before fire', busEvent);
    const { type } = busEvent;

    if (!type) {
      throw new Error(
        `Attempted to fire an event with no type! ${JSON.stringify(busEvent)}`
      );
    }

    this.eventsRunningCount++;
    let settle: () => void;
    const thisEntry: QueuedFire = {
      done: new Promise<void>((resolve) => {
        settle = resolve;
      }),
    };
    const release = () => {
      if (this.queuedFireByType.get(type) === thisEntry) {
        this.queuedFireByType.delete(type);
      }
    };
    let started = false;
    let gaveUp = false;
    abandoned?.then(() => {
      gaveUp = true;
      if (started) {
        release();
        settle();
      }
    });
    try {
      const run = async () => {
        started = true;
        try {
          if (!isCurrent || isCurrent()) {
            await this.runHandlers(busEvent, instance, () => !gaveUp);
          }
        } finally {
          release();
        }
      };
      const previousEntry = this.queuedFireByType.get(type);
      // Queue this fire before any handler runs, so a handler that fires this type again waits behind it.
      this.queuedFireByType.set(type, thisEntry);
      // With nothing of this type queued, run straight away so the handlers start synchronously as they always have.
      const thisFire = previousEntry
        ? this.runAfter(previousEntry.done, type, run)
        : run();
      thisFire.then(settle, settle);

      await thisFire;
    } finally {
      release();
      this.eventsRunningCount--;

      if (this.waitForEmptyPromise && this.eventsRunningCount === 0) {
        // If waitForEmpty is waiting for all the events to finish and we've just finished the last one, then let it
        // know.
        this.waitForEmptyPromise.doResolve();
      }
    }

    logEvent('After fire', busEvent);
  }

  /**
   * Fires a pre event and reports what its handlers decided. Handlers run as {@link fire} runs them: in order, each
   * awaited, queued behind an earlier fire of the same type. `cancel` is read once, after the last handler settles,
   * so a handler may set it after an `await`.
   *
   * A throw or rejection skips the later handlers and gives `failed` with the thrown value itself. The gate logs that
   * failure, so callers don't log it again. A fire that `isCurrent` reports stale, before or after the handlers run,
   * gives `canceled`, even when a handler failed.
   *
   * @param busEvent The pre event. Handlers may set its `cancel`.
   * @param instance The instance passed to the handlers.
   * @param isCurrent Reports whether the action the event belongs to is still wanted.
   */
  async gate<T extends BusEvent & { cancel?: boolean }>(
    busEvent: T,
    instance: ChatInstance,
    isCurrent?: () => boolean
  ): Promise<GateOutcome> {
    try {
      await this.fire(busEvent, instance, isCurrent);
    } catch (error) {
      consoleError(
        `A handler for "${busEvent.type}" failed, so the chat stopped the action.`,
        error
      );
      return isCurrent && !isCurrent()
        ? { kind: 'canceled' }
        : { kind: 'failed', error };
    }
    if (busEvent.cancel || (isCurrent && !isCurrent())) {
      return { kind: 'canceled' };
    }
    return { kind: 'accepted' };
  }

  /**
   * Fires a notice. Every handler runs now, in registration order, and nothing waits for one that returns a Promise.
   * A handler that throws or rejects is logged, and the others still run.
   *
   * @param busEvent A single event.
   * @param instance The instance passed to the handlers.
   */
  notify<T extends BusEvent>(busEvent: T, instance: ChatInstance) {
    logEvent('Before fire', busEvent);
    const { type } = busEvent;
    const report = (error: unknown) => {
      consoleError(
        `A handler for "${type}" failed. The chat logged the error and went on.`,
        error
      );
    };
    // Copy the array in case it's modified by an event handler.
    const handlersCopy = this.handlersByType.get(type)?.slice() ?? [];
    handlersCopy.forEach((handler) => {
      try {
        const result = handler(busEvent, instance);
        if (typeof (result as PromiseLike<unknown>)?.then === 'function') {
          Promise.resolve(result).catch(report);
        }
      } catch (error) {
        report(error);
      }
    });
    logEvent('After fire', busEvent);
  }

  /**
   * Fires a pre event during cleanup the chat must finish, such as destroy. Handlers can still set the event's
   * payload, but `cancel` is never read, and the wait for all the handlers together ends after
   * `REQUIRED_CLEANUP_TIMEOUT_MS`. A failure or a timeout is logged once, and the caller goes on either way. Edits a
   * handler makes after the timeout are too late to be used.
   *
   * The wait includes time queued behind an earlier fire of the same type. If that uses all of it, this event's
   * handlers never run. At the timeout, the handler running finishes alone and the later ones aren't called, so none
   * starts for something the chat already cleaned up.
   *
   * @param busEvent The pre event.
   * @param instance The instance passed to the handlers.
   * A `budget` already spent gives `timedOut` at once. It logs that only when the event type has handlers.
   *
   * @param budget The time left, when the cleanup already spent some waiting on other handlers. The caller stops it.
   */
  async gateForCleanup<T extends BusEvent>(
    busEvent: T,
    instance: ChatInstance,
    budget?: CleanupBudget
  ): Promise<CleanupOutcome> {
    const { type } = busEvent;
    const logTimeout = (): CleanupOutcome => {
      consoleError(
        `The handlers for "${type}" didn't settle within ${REQUIRED_CLEANUP_TIMEOUT_MS / 1000} seconds, so the chat went on with its cleanup without them.`
      );
      return 'timedOut';
    };
    if (budget?.isSpent()) {
      // With no handlers, nothing was left waiting, so there is no timeout to report.
      return this.hasListeners(type) ? logTimeout() : 'timedOut';
    }
    const time = budget ?? startCleanupBudget();
    const timedOut = time.spent.then(() => CLEANUP_TIMED_OUT);
    const fired = this.fire(
      busEvent,
      instance,
      () => !time.isSpent(),
      timedOut
    );
    // A failure after the timeout has nobody left to tell; the timeout was already logged.
    fired.catch(noop);
    try {
      if ((await Promise.race([fired, timedOut])) === CLEANUP_TIMED_OUT) {
        return logTimeout();
      }
      return 'settled';
    } catch (error) {
      consoleError(
        `A handler for "${type}" failed. The chat can't stop this cleanup, so it logged the error and went on.`,
        error
      );
      return 'failed';
    } finally {
      if (!budget) {
        time.stop();
      }
    }
  }

  /**
   * Runs the handlers once the previous fire of the same type settles, or rejects if that takes longer than
   * `QUEUED_FIRE_TIMEOUT_MS`.
   */
  private async runAfter(
    previousFire: Promise<void>,
    type: BusEventType,
    run: () => Promise<void>
  ) {
    let timer: ReturnType<typeof setTimeout>;
    const timedOut = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(
          new Error(
            `A ${type} event waited ${QUEUED_FIRE_TIMEOUT_MS / 1000} seconds for an earlier ${type} event that had not finished, so the chat skipped its handlers. Make sure every ${type} handler settles its Promise and does not wait on a chat call that fires ${type} again, such as addMessage from a receive handler.`
          )
        );
      }, QUEUED_FIRE_TIMEOUT_MS);
    });
    try {
      await Promise.race([previousFire, timedOut]);
    } finally {
      clearTimeout(timer);
    }
    await run();
  }

  /**
   * Calls every handler registered for the event's type, one after another, while `shouldGoOn` reports true.
   */
  private async runHandlers<T extends BusEvent>(
    busEvent: T,
    instance: ChatInstance,
    shouldGoOn: () => boolean
  ) {
    const { type } = busEvent;
    const handlersForType = this.handlersByType.get(type);
    if (!handlersForType?.length) {
      return;
    }
    // Copy the array in case it's modified by an event handler.
    const handlersCopy = handlersForType.slice();
    await asyncForEach(handlersCopy, (handler: EventBusHandler) => {
      if (!shouldGoOn()) {
        return undefined;
      }
      const result = handler(busEvent, instance);
      if (result && !(result instanceof Promise)) {
        consoleWarn(
          `An event handler for event ${type} returned a non-promise. This might be a mistake.`,
          result
        );
      }
      return result;
    });
  }

  /**
   * Fires handlers for the given event type synchronously, in registration order. A handler that throws or rejects is
   * logged, and the others still run.
   *
   * @param busEvent A single event.
   * @param instance The current instance of the Carbon AI Chat that is passed to the event handlers
   */
  fireSync<T extends BusEvent>(busEvent: T, instance: ChatInstance) {
    logEvent('Before fire', busEvent);

    const { type } = busEvent;
    const report = (error: unknown) => {
      consoleError(
        `An event handler for ${type} threw, so the chat ignored the error and continued.`,
        error
      );
    };

    // Run all the handlers for the given type.
    const handlersForType = this.handlersByType.get(type);
    if (handlersForType && handlersForType.length) {
      // Copy the array in case it's modified by an event handler.
      const handlersCopy = handlersForType.slice();
      handlersCopy.forEach((handler) => {
        try {
          const result = handler(busEvent, instance);
          if (typeof (result as PromiseLike<unknown>)?.then === 'function') {
            Promise.resolve(result).catch(report);
          }
        } catch (error) {
          report(error);
        }
      });
    }

    logEvent('After fire', busEvent);
  }

  hasListeners(type: BusEventType) {
    return Boolean(this.handlersByType.get(type)?.length);
  }

  /** Like {@link hasListeners}, but leaves out the chat's own handlers from {@link onInternal}. */
  hasHostListeners(type: BusEventType) {
    return Boolean(
      this.handlersByType
        .get(type)
        ?.some((handler) => !this.internalHandlers.has(handler))
    );
  }

  /**
   * This function will wait for all executing async events to finish. If any new events are fired while this
   * function is waiting, it will wait for those as well.
   */
  async waitForEmpty() {
    if (this.eventsRunningCount === 0) {
      return;
    }

    if (!this.waitForEmptyPromise) {
      this.waitForEmptyPromise = resolvablePromise();
    }

    await this.waitForEmptyPromise;

    this.waitForEmptyPromise = null;
  }

  /**
   * Adds the given event handler as a listener for events of the given type.
   *
   * @param handlers The handler or handlers along with the event type to start listening for events.
   * @returns The instance for method chaining.
   */
  on(handlers: TypeAndHandler | TypeAndHandler[]) {
    const data = asArray(handlers);
    data.forEach(({ type, handler }) => {
      if (!type) {
        throw new Error(
          `Attempted to listen to an event with no type: "${type}"!`
        );
      }

      if (typeof handler === 'function') {
        if (!this.handlersByType.has(type)) {
          this.handlersByType.set(type, []);
        }
        const handlersForType = this.handlersByType.get(type);
        handlersForType.push(handler);
      } else {
        consoleError(HANDLER_NOT_FUNCTION, handler);
      }
    });
    return this;
  }

  /**
   * {@link on} for a handler the chat registers for itself, which {@link hasHostListeners} doesn't
   * count. Such a handler must not edit the event's payload.
   */
  onInternal(handlers: TypeAndHandler | TypeAndHandler[]) {
    asArray(handlers).forEach(({ handler }) => {
      if (typeof handler === 'function') {
        this.internalHandlers.add(handler);
      }
    });
    return this.on(handlers);
  }

  /**
   * Removes an event listener that was previously added via {@link on} or {@link once}.
   *
   * @param handlers The handler or handlers along with the event type to stop listening for events.
   * @returns The instance for method chaining.
   */
  off(handlers: TypeAndHandler | TypeAndHandler[]) {
    const data: TypeAndHandler[] = asArray(handlers);
    data.forEach(({ type, handler }) => {
      const handlersForType = this.handlersByType.get(type);
      if (handlersForType) {
        if (handler) {
          // A handler added with on matches first, as it always has; otherwise a pending once wrapper for it does.
          let index = handlersForType.indexOf(handler);
          if (index === -1) {
            index = handlersForType.findIndex(
              (registered) =>
                this.onceHandlerSources.get(registered) === handler
            );
          }
          if (index !== -1) {
            handlersForType.splice(index, 1);
          }
        } else {
          // If no handler is specified, unsubscribe all the handlers.
          this.handlersByType.set(type, []);
        }
      }
    });
    return this;
  }

  /**
   * Adds the given event handler as a listener for events of the given type. After the first event is handled, this
   * handler will automatically be removed.
   *
   * @param handlers The handler or handlers along with the event type to start listening for an event.
   * @returns The instance for method chaining.
   */
  once(handlers: TypeAndHandler | TypeAndHandler[]) {
    const data = asArray(handlers);
    data.forEach(({ type, handler }) => {
      if (typeof handler === 'function') {
        const onceHandler = (event: BusEvent, instance: ChatInstance) => {
          this.off({ type, handler: onceHandler });
          return handler(event, instance);
        };
        this.onceHandlerSources.set(onceHandler, handler);
        this.on({ type, handler: onceHandler });
      } else {
        consoleError(HANDLER_NOT_FUNCTION, handler);
      }
    });
    return this;
  }

  /**
   * Outputs debug information for all of the currently registered event bus listeners.
   */
  logListeners() {
    this.handlersByType.forEach((listeners, type) => {
      console.group(`Event ${type} (${listeners.length})`);
      listeners.forEach((listener) => {
        consoleLog('Listener', listener);
      });
      console.groupEnd();
    });
  }

  clear() {
    this.handlersByType.clear();
    return this;
  }
}

/**
 * Outputs the given event to the console.
 */
function logEvent(message: string, busEvent: BusEvent) {
  if (isEnableDebugLog()) {
    // If this object is modified after we log it, the output may not actually show the original value so making a
    // copy ensure we see the actual value that it had at this moment.
    const eventCopy = cloneDeep(busEvent);
    debugLog(`[EventBus] ${message}`, eventCopy);
  }
}

export { EventBus, createOpenCleanupBudget, startCleanupBudget };
export type { CleanupBudget, OpenCleanupBudget };
