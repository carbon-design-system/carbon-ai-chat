/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createConversationInstance } from './services/conversationInstance';
import { applyConversationConfig } from './services/applyConfig';
import type { ServiceManager } from './services/ServiceManager';
import type { ChatClaim } from './registry';
import type { ChatSDKConfig } from '../types/config/ChatSDKConfig';
import { createSDKAppConfig } from './sdkAppConfig';
import type { ChatInstance } from '../types/instance/ChatSDKInstance';
import type { EventBusSubscription } from '../types/instance/EventHandlers';
import { asArray } from './utils/lang/arrayUtils';

/**
 * What `createChatSDK` hands back: the conversation, plus the verbs that end
 * its life. Callbacks receive the chat's instance, which has none of these
 * verbs, so code the chat calls into can't tear down the chat that called it.
 * Internal in 1.x.
 *
 * A released handle still reaches its conversation while the chat runs,
 * whichever handle holds it now: see {@link ChatSDKHandle.release}. Once the
 * chat has shut down or been destroyed, every member that returns a promise
 * rejects with an `Error` that names the member and says what to do next. One
 * that returns nothing does nothing, and `state` keeps its last value and
 * notifies nobody. A call that started before then settles as it would have.
 * The instance that callbacks receive rejects the same way.
 *
 * @experimental
 */
interface ChatSDKHandle extends ChatInstance {
  /**
   * Drops this handle's hold on the conversation. The chat keeps running for
   * a grace window, 3000 ms by default, and a create on its namespace inside
   * the window gets it back. When the window runs out, the chat shuts down:
   * requests and uploads are cancelled, and a human agent conversation is
   * disconnected without ending it. Saved state stays, and no persistence
   * callback hears of it. Calling it again does nothing.
   *
   * While the chat runs, the released handle still reaches it: `messaging`
   * and `serviceDesk` calls go to the conversation, and `state.get()` returns
   * its current state. Its listeners stop: the `on` and `once` handlers and
   * state listeners it added are removed, so a handle that adopts the chat
   * never runs them. It takes no new ones, and `off` is safe to call but
   * changes nothing, since release already removed its handlers.
   * `updateConfig` changes nothing, and `destroy` still ends the conversation.
   *
   * Once the chat has shut down, the handle reaches nothing, not even a new
   * chat on the same namespace: members that return a promise reject, the
   * rest do nothing, and `state.get()` keeps the chat's last state. Catch the
   * rejection where a late call can happen, or use the handle from the latest
   * create on the namespace.
   */
  release(): void;

  /**
   * Ends the conversation for good, even if another handle holds it, and
   * nothing can get it back afterward. Shutdown starts now. A live human
   * agent conversation ends as `messaging.restartConversation()` ends one:
   * handlers see the end-of-chat events but can't cancel them. Saved session
   * state is cleared, or, when the host owns it, `onStateChange` gets the
   * cleared value once. A create on the namespace waits for all of it.
   * Calling it again does nothing. From here on, members that return a
   * promise reject, on this handle and any other.
   */
  destroy(): void;

  /**
   * Replaces the config rather than merging into it, so a field left out
   * returns to its default. Copies what it's given, as `createChatSDK` does.
   * Resolves once the change has been applied. On a released handle whose chat
   * still runs, it resolves and changes nothing.
   *
   * Rejects, changing nothing, if the new namespace already has a chat, or
   * once the chat has shut down or been destroyed.
   */
  updateConfig(next: ChatSDKConfig): Promise<void>;
}

/**
 * What each member does once its chat has shut down: one that returns a
 * promise rejects, and any other does nothing. Derived from the member's type,
 * so a wrong or missing row fails to compile.
 */
type StoppedRules<T> = {
  [K in keyof T]: T[K] extends (...args: never[]) => Promise<unknown>
    ? 'reject'
    : 'ignore';
};

const MESSAGING_RULES: StoppedRules<ChatInstance['messaging']> = {
  send: 'reject',
  stop: 'reject',
  failTurn: 'reject',
  clearError: 'ignore',
  addFile: 'reject',
  removeFile: 'ignore',
  upsertMessage: 'reject',
  removeMessages: 'reject',
  clearConversation: 'reject',
  insertHistory: 'reject',
  restartConversation: 'reject',
};

const SERVICE_DESK_RULES: StoppedRules<ChatInstance['serviceDesk']> = {
  startConversation: 'reject',
  stopScreenShare: 'reject',
  endConversation: 'reject',
  updateIsSuspended: 'reject',
};

/**
 * Why calls no longer reach a chat. For a handle: the chat shut down after a
 * release, or this handle or another one destroyed it. `'shutDown'` is for the
 * instance callbacks get: a boot that fails shuts down a chat that never had a
 * handle to release.
 */
type Stopped = 'released' | 'shutDown' | 'destroyed' | 'destroyedElsewhere';

const USE_LATEST_HANDLE =
  'Call it on the handle from the latest createChatSDK call on its namespace.';

/** What happened to the chat, and what the caller does next. */
const STOPPED_TEXT: Record<Stopped, { cause: string; next: string }> = {
  released: {
    cause: 'This chat shut down after its handle was released',
    next: USE_LATEST_HANDLE,
  },
  shutDown: {
    cause: 'This chat has shut down',
    next: USE_LATEST_HANDLE,
  },
  destroyed: {
    cause: 'This chat was destroyed',
    next: 'Start a new chat.',
  },
  destroyedElsewhere: {
    cause: 'Another handle destroyed this chat',
    next: 'Start a new chat.',
  },
};

/** What a call on a stopped chat rejects with, naming its member. */
function stoppedError(why: Stopped, member: string) {
  const { cause, next } = STOPPED_TEXT[why];
  return new Error(`${cause}, so ${member} did nothing. ${next}`);
}

/** Copies `members` with each one checking `stopped` first. */
function guardMembers<T extends object>(
  name: string,
  members: T,
  rules: StoppedRules<T>,
  stopped: () => Stopped | undefined
): T {
  const guarded = {} as Record<keyof T, unknown>;
  (Object.keys(rules) as (keyof T & string)[]).forEach((key) => {
    const member = members[key] as (...args: unknown[]) => unknown;
    guarded[key] = (...args: unknown[]) => {
      const why = stopped();
      if (!why) {
        return member(...args);
      }
      return rules[key] === 'reject'
        ? Promise.reject(stoppedError(why, `${name}.${key}`))
        : undefined;
    };
  });
  return guarded as T;
}

/** The members of a conversation that act on it, each checking `stopped` first. */
function guardCalls(
  { messaging, serviceDesk }: Pick<ChatInstance, 'messaging' | 'serviceDesk'>,
  stopped: () => Stopped | undefined
) {
  return {
    messaging: guardMembers('messaging', messaging, MESSAGING_RULES, stopped),
    serviceDesk: guardMembers(
      'serviceDesk',
      serviceDesk,
      SERVICE_DESK_RULES,
      stopped
    ),
  };
}

/**
 * Builds the instance that a chat with no view passes to callbacks and event
 * handlers. A backend callback can call it long after the chat is gone, so its
 * calls reject then, as a handle's do.
 */
function createCallbackInstance(serviceManager: ServiceManager): ChatInstance {
  const conversation = createConversationInstance(
    serviceManager,
    () => instance
  );
  const instance: ChatInstance = {
    ...conversation,
    ...guardCalls(conversation, () => {
      if (serviceManager.isDestroyed) {
        return 'destroyed';
      }
      return serviceManager.isShutdown ? 'shutDown' : undefined;
    }),
  };
  return instance;
}

/** The chat behind each handle, for the prebuilt chat and tests. */
const chats = new WeakMap<ChatSDKHandle, ServiceManager>();

/** Each handle's registry claim, for the prebuilt chat's namespace changes. */
const claims = new WeakMap<ChatSDKHandle, ChatClaim<ServiceManager>>();

/**
 * Wraps a chat in a handle. With a registry claim, the handle is the claim
 * (ADR-0003). Without one, as for the prebuilt chat, releasing shuts the chat
 * down at once.
 */
function createHandle(
  serviceManager: ServiceManager,
  claim?: ChatClaim<ServiceManager>
): ChatSDKHandle {
  const { publicStateService } = serviceManager;
  let released = false;
  let destroyedHere = false;
  /** This handle's `state` subscriptions, dropped when it lets go. */
  const unsubscribes = new Set<() => void>();
  /**
   * The `on` and `once` handlers this handle added that are still on the bus,
   * so a release removes them and nobody else's.
   */
  let handlers: EventBusSubscription[] = [];

  /** True once another handle destroyed the chat. */
  const destroyedElsewhere = () => serviceManager.isDestroyed && !destroyedHere;

  /**
   * Why this handle's calls no longer reach its chat, or `undefined` while
   * they do. A released handle reaches its chat until the chat shuts down.
   */
  const stopped = (): Stopped | undefined => {
    if (serviceManager.isDestroyed) {
      return destroyedHere ? 'destroyed' : 'destroyedElsewhere';
    }
    return serviceManager.isShutdown ? 'released' : undefined;
  };

  /** True once this handle takes no new handlers or state listeners. */
  const listenersStopped = () => released || destroyedElsewhere();

  /** Removes this handle's handlers and state listeners. */
  const letGo = () => {
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    unsubscribes.clear();
    const added = handlers;
    handlers = [];
    added.forEach((subscription) => serviceManager.eventBus.off(subscription));
  };

  /**
   * Records what `on` or `once` added. The bus skips a handler that isn't a
   * function, so this does too: a release must never remove a type's whole
   * list.
   */
  const record = (added: EventBusSubscription | EventBusSubscription[]) => {
    handlers.push(
      ...asArray(added).filter(({ handler }) => typeof handler === 'function')
    );
  };

  /** Drops what came off the bus from the record of this handle's handlers. */
  const forget = (removed: EventBusSubscription[]) => {
    removed.forEach(({ type, handler }) => {
      if (handler) {
        // The bus removes one registration of a handler; so does this.
        const index = handlers.findIndex(
          (added) => added.type === type && added.handler === handler
        );
        if (index !== -1) {
          handlers.splice(index, 1);
        }
      } else {
        handlers = handlers.filter((added) => added.type !== type);
      }
    });
  };

  const track = (subscribe: () => () => void) => {
    if (listenersStopped()) {
      return () => {};
    }
    const unsubscribe = subscribe();
    unsubscribes.add(unsubscribe);
    return () => {
      unsubscribes.delete(unsubscribe);
      unsubscribe();
    };
  };

  const conversation = createConversationInstance(serviceManager, () => handle);
  const handle: ChatSDKHandle = {
    ...guardCalls(conversation, stopped),
    state: {
      // A chat's store keeps its last value once it shuts down.
      get: () => publicStateService.get(),
      subscribe: (listener) =>
        track(() => publicStateService.subscribe(listener)),
      select: (selector, listener, options) =>
        track(() => publicStateService.select(selector, listener, options)),
    },
    on: (added) => {
      if (listenersStopped()) {
        return handle;
      }
      conversation.on(added);
      record(added);
      return handle;
    },
    off: (removed) => {
      // Release already removed this handle's handlers from the bus, and the
      // bus can't tell them from an adopter's.
      if (released) {
        return handle;
      }
      forget(asArray(removed));
      conversation.off(removed);
      return handle;
    },
    once: (added) => {
      if (listenersStopped()) {
        return handle;
      }
      // Straight to the bus, which says when a handler fires and comes off.
      serviceManager.eventBus.once(added, (fired) => forget([fired]));
      record(added);
      return handle;
    },
    release: () => {
      if (released || destroyedHere) {
        return;
      }
      released = true;
      letGo();
      if (claim) {
        claim.release();
      } else {
        void serviceManager.shutdown();
      }
    },
    destroy: () => {
      // Released or not, this handle destroyed the chat unless another got
      // there first.
      if (!serviceManager.isDestroyed) {
        destroyedHere = true;
      }
      void serviceManager.destroy();
      claim?.end();
    },
    updateConfig: async (next) => {
      const why = stopped();
      if (why) {
        throw stoppedError(why, 'updateConfig');
      }
      // The chat may have another handle's config by now.
      if (released) {
        return undefined;
      }
      // First, so a collision rejects before anything applies.
      claim?.move(next.namespace);
      return applyConversationConfig(serviceManager, createSDKAppConfig(next));
    },
  };
  chats.set(handle, serviceManager);
  if (claim) {
    claims.set(handle, claim);
  }
  return handle;
}

/**
 * The service manager behind a handle, or `undefined` for anything else.
 * Internal: never exported from an entry.
 */
function chatOf(handle: ChatSDKHandle): ServiceManager | undefined {
  return chats.get(handle);
}

/**
 * The registry claim behind a handle, or `undefined` for a chat that doesn't
 * reuse. Internal: never exported from an entry.
 */
function claimOf(handle: ChatSDKHandle): ChatClaim<ServiceManager> | undefined {
  return claims.get(handle);
}

export { createCallbackInstance, createHandle, chatOf, claimOf };
export type { ChatSDKHandle };
