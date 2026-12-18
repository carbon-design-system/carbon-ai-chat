/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Once a chat shuts down, a call on its instance can't reach anything, but a
 * host that still holds the instance had no way to tell. This guard makes the
 * call say so: a member that returns a promise rejects, and any other member
 * logs a console error on its first call and does nothing. Cleanup and reads
 * stay quiet, so teardown code keeps working.
 */

import { consoleError } from '../../sdk/utils/miscUtils';
import type { ChatInstance } from '../../types/instance/ChatInstance';
import type { CustomPanelInstance } from '../../types/instance/apiTypes';

/**
 * What a member of a shut-down chat's instance does:
 *
 * - `'reject'` returns a rejected promise.
 * - `'log'` logs on its first call, does nothing, and returns `undefined`.
 * - `'exempt'` works as before: cleanup, reads, and plain properties.
 * - `{ log }` logs on its first call, does nothing, and returns what `log`
 *   makes from the guarded instance.
 * - `{ returns }` always runs, because it only reads, and guards the object
 *   it returns with its own table. After the shutdown it logs on its first
 *   call too.
 * - A nested table guards an object member's own members.
 *
 * The member's type limits its rule: only a member that returns a promise
 * can reject, and only one that returns nothing can log plainly. One that
 * returns a value logs through `{ log }`, which supplies it, so a host's
 * `.then` never meets `undefined` and teardown code never meets a rejection.
 */
type RetiredRule<T> = T extends (...args: never[]) => Promise<unknown>
  ? 'reject' | 'exempt'
  : T extends (...args: never[]) => infer R
    ? | ([R] extends [void] ? 'log' : never)
      | 'exempt'
      | { log: (guarded: ChatInstance) => unknown }
      | { returns: RetiredTable<object> }
    : 'exempt' | RetiredTable<T>;

/** Any rule, whatever the member's type. */
type AnyRule =
  | 'reject'
  | 'log'
  | 'exempt'
  | { log: (guarded: ChatInstance) => unknown }
  | { returns: RetiredTable<object> }
  | RetiredTable<object>;

/**
 * A rule for every member. A member added to or removed from the type fails
 * to compile until its row changes.
 */
type RetiredTable<T> = {
  readonly [K in keyof T]-?: RetiredRule<NonNullable<T[K]>>;
};

const returnsInstance = { log: (guarded: ChatInstance) => guarded };
const returnsUnsubscribe = { log: () => () => {} };

const PANEL_TABLE: RetiredTable<CustomPanelInstance> = {
  hostElement: 'exempt',
  open: 'reject',
  close: 'reject',
};

const RETIRED_INSTANCE_TABLE: RetiredTable<ChatInstance> = {
  state: {
    get: 'exempt',
    subscribe: returnsUnsubscribe,
    select: returnsUnsubscribe,
  },
  messaging: {
    send: 'reject',
    stop: 'reject',
    failTurn: 'reject',
    clearError: 'log',
    updateRequest: 'reject',
    addFile: 'reject',
    removeFile: 'log',
    upsertMessage: 'reject',
    removeMessages: 'reject',
    clearConversation: 'reject',
    insertHistory: 'reject',
    restartConversation: 'reject',
    addMessage: 'reject',
    addMessageChunk: 'reject',
  },
  serviceDesk: {
    startConversation: 'reject',
    stopScreenShare: 'reject',
    endConversation: 'reject',
    updateIsSuspended: 'reject',
  },
  input: {
    updateRawValue: 'log',
    updateContent: 'reject',
    updateStructuredData: 'log',
    getEditor: 'reject',
  },
  customPanels: {
    getPanel: { returns: PANEL_TABLE as RetiredTable<object> },
  },
  on: returnsInstance,
  off: 'exempt',
  once: returnsInstance,
  getState: 'exempt',
  serviceManager: 'exempt',
  writeableElements: 'exempt',
  requestFocus: { log: () => false },
  send: 'reject',
  changeView: 'reject',
  updateInputFieldVisibility: 'log',
  updateInputIsDisabled: 'log',
  updateAssistantUnreadIndicatorVisibility: 'log',
  scrollToMessage: 'log',
  updateCatastrophicErrorPanel: 'log',
  restartConversation: 'reject',
  doAutoScroll: 'log',
  updateIsMessageLoadingCounter: 'log',
  updateIsChatLoadingCounter: 'log',
  destroySession: 'reject',
};

/** What a call on a shut-down chat's instance says, naming its member. */
function retiredMessage(member: string) {
  return `This chat shut down after it was removed from the page, so ${member} did nothing. Call it on the instance that the chat's next mount passes to onBeforeRender.`;
}

/** One guarded instance's state, shared by its members and its panels. */
interface Guard {
  /** The guarded instance, which `on` and `once` return. */
  instance: ChatInstance;
  /** Whether the chat has shut down, read at each call. */
  isRetired: () => boolean;
  /** The members that already logged, so each logs once. */
  reported: Set<string>;
  /** Each object a `{ returns }` member handed out, guarded once. */
  returned: WeakMap<object, object>;
}

function isTable(rule: AnyRule): rule is RetiredTable<object> {
  return typeof rule === 'object' && !('log' in rule) && !('returns' in rule);
}

function report(guard: Guard, name: string, message = retiredMessage(name)) {
  if (!guard.reported.has(name)) {
    guard.reported.add(name);
    consoleError(message);
  }
}

/**
 * Wraps one member. While the chat lives it calls through, and after that it
 * follows its rule. A call that started before the shutdown settles as it
 * would have, because the check runs only at call time.
 */
function guardMember(
  source: Record<string, unknown>,
  key: string,
  name: string,
  rule: AnyRule,
  guard: Guard
) {
  return (...args: unknown[]) => {
    const member = source[key] as (...memberArgs: unknown[]) => unknown;
    const retired = guard.isRetired();
    if (typeof rule === 'object' && 'returns' in rule) {
      if (retired) {
        report(
          guard,
          name,
          `This chat shut down after it was removed from the page, so what ${name} returns does nothing. Call it on the instance that the chat's next mount passes to onBeforeRender.`
        );
      }
      const result = member(...args);
      if (!result || typeof result !== 'object') {
        return result;
      }
      // The same object each time, as the unguarded member returns.
      if (!guard.returned.has(result)) {
        guard.returned.set(
          result,
          guardObject(result, rule.returns, guard, `${name}()`)
        );
      }
      return guard.returned.get(result);
    }
    if (!retired) {
      return member(...args);
    }
    if (rule === 'reject') {
      return Promise.reject(new Error(retiredMessage(name)));
    }
    report(guard, name);
    return typeof rule === 'object' && 'log' in rule
      ? rule.log(guard.instance)
      : undefined;
  };
}

/**
 * Builds the guarded copy of one object, member by member, from its table.
 * Exempt properties read through to the object, so one set later, such as
 * `serviceManager`, still shows.
 */
function guardObject<T extends object>(
  target: T,
  table: RetiredTable<T>,
  guard: Guard,
  path = ''
): T {
  const source = target as unknown as Record<string, unknown>;
  const guarded: Record<string, unknown> = {};
  for (const [key, rule] of Object.entries(table as Record<string, AnyRule>)) {
    const name = path ? `${path}.${key}` : key;
    if (rule === 'exempt' && typeof source[key] === 'function') {
      // A plain value, so a host can spy on it as before.
      guarded[key] = source[key];
    } else if (rule === 'exempt') {
      Object.defineProperty(guarded, key, {
        configurable: true,
        enumerable: true,
        get: () => source[key],
        set: (value) => {
          source[key] = value;
        },
      });
    } else if (isTable(rule)) {
      const inner = source[key];
      guarded[key] =
        inner && typeof inner === 'object'
          ? guardObject(inner, rule, guard, name)
          : inner;
    } else {
      guarded[key] = guardMember(source, key, name, rule, guard);
    }
  }
  return guarded as T;
}

/**
 * Wraps a prebuilt chat's instance so that, once `isRetired` returns `true`,
 * its calls follow {@link RETIRED_INSTANCE_TABLE}. Each member logs at most
 * once per instance.
 */
function guardRetiredInstance(
  instance: ChatInstance,
  isRetired: () => boolean
): ChatInstance {
  const guard: Guard = {
    instance: undefined,
    isRetired,
    reported: new Set(),
    returned: new WeakMap(),
  };
  guard.instance = guardObject(instance, RETIRED_INSTANCE_TABLE, guard);
  return guard.instance;
}

export { guardRetiredInstance, RETIRED_INSTANCE_TABLE };
export type { AnyRule as AnyRetiredRule, RetiredTable };
