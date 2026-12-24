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
 * whichever handle holds it now: see {@link ChatSDKHandle.release}. Once
 * another handle destroys the chat, the members that return a promise
 * reject, the rest do nothing, except `off`, and `state` keeps its last value
 * and notifies nobody.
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
   * chat on the same namespace: members that return a promise resolve doing
   * nothing, except `addFile`, which rejects, and `state.get()` keeps the
   * chat's last state. If another handle destroys the chat, its members
   * reject, as any other handle's do.
   */
  release(): void;

  /**
   * Ends the conversation for good, even if another handle holds it, and
   * nothing can get it back afterward. Shutdown starts now. A live human
   * agent conversation ends as `messaging.restartConversation()` ends one:
   * handlers see the end-of-chat events but can't cancel them. Saved session
   * state is cleared, or, when the host owns it, `onStateChange` gets the
   * cleared value once. A create on the namespace waits for all of it.
   * Calling it again does nothing.
   */
  destroy(): void;

  /**
   * Replaces the config rather than merging into it, so a field left out
   * returns to its default. Copies what it's given, as `createChatSDK` does.
   * Resolves once the change has been applied. Resolves doing nothing
   * once this handle is released or its chat has shut down.
   *
   * Rejects, changing nothing, if the new namespace already has a chat, or if
   * another handle destroyed the chat.
   */
  updateConfig(next: ChatSDKConfig): Promise<void>;
}

/**
 * What a member returns: a promise with no value, a promise with one, or
 * nothing. Derived from its type, so a wrong label fails to compile.
 */
type ReturnKind<F> = F extends (...args: never[]) => Promise<infer R>
  ? [R] extends [void]
    ? 'promise'
    : 'value'
  : 'nothing';

/** Each member's {@link ReturnKind}, which tells a stopped handle what to return. */
type Returns<T> = { [K in keyof T]: ReturnKind<T[K]> };

const MESSAGING_RETURNS: Returns<ChatInstance['messaging']> = {
  send: 'promise',
  stop: 'promise',
  failTurn: 'promise',
  clearError: 'nothing',
  addFile: 'value',
  removeFile: 'nothing',
  upsertMessage: 'promise',
  removeMessages: 'promise',
  clearConversation: 'promise',
  insertHistory: 'promise',
  restartConversation: 'promise',
};

const SERVICE_DESK_RETURNS: Returns<ChatInstance['serviceDesk']> = {
  startConversation: 'promise',
  stopScreenShare: 'promise',
  endConversation: 'promise',
  updateIsSuspended: 'promise',
};

/**
 * Why a handle's calls no longer reach its chat: it released a chat that has
 * since shut down, or another handle destroyed the chat.
 */
type Stopped = 'released' | 'destroyedElsewhere' | undefined;

const DESTROYED_MESSAGE =
  'Another handle destroyed this chat, so the call did nothing. Start a new chat.';

const RELEASED_MESSAGE =
  'This chat handle was released and its chat has shut down, so addFile attached nothing. Use the handle from the latest create on its namespace.';

/**
 * What a stopped handle's member returns instead of reaching the chat. A
 * released handle's promise resolves, unless the caller expects a value.
 */
function stoppedResult(
  stopped: Stopped,
  kind: 'promise' | 'value' | 'nothing'
) {
  if (kind === 'nothing') {
    return undefined;
  }
  if (stopped === 'released') {
    return kind === 'promise'
      ? Promise.resolve(undefined)
      : Promise.reject(new Error(RELEASED_MESSAGE));
  }
  return Promise.reject(new Error(DESTROYED_MESSAGE));
}

/** Copies `members` with each one checking `stopped` first. */
function guard<T extends object>(
  members: T,
  returns: Returns<T>,
  stopped: () => Stopped
): T {
  const guarded = {} as Record<keyof T, unknown>;
  (Object.keys(returns) as (keyof T & string)[]).forEach((key) => {
    const member = members[key] as (...args: unknown[]) => unknown;
    guarded[key] = (...args: unknown[]) => {
      const why = stopped();
      return why ? stoppedResult(why, returns[key]) : member(...args);
    };
  });
  return guarded as T;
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
   * The `on` and `once` handlers this handle added and hasn't removed, so a
   * release removes them and nobody else's.
   */
  let handlers: EventBusSubscription[] = [];

  /** True once another handle destroyed the chat. */
  const destroyedElsewhere = () => serviceManager.isDestroyed && !destroyedHere;

  /**
   * Why this handle's calls no longer reach its chat, or `undefined` while
   * they do. A released handle reaches its chat until the chat shuts down.
   * The handle that destroyed the chat still reaches it, as before: the
   * chat's own members do nothing, or reject, once it has shut down.
   */
  const stopped = (): Stopped => {
    if (destroyedElsewhere()) {
      return 'destroyedElsewhere';
    }
    return released && serviceManager.isShutdown ? 'released' : undefined;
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

  /** Drops what `off` removes from the record of this handle's handlers. */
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
    messaging: guard(conversation.messaging, MESSAGING_RETURNS, stopped),
    serviceDesk: guard(conversation.serviceDesk, SERVICE_DESK_RETURNS, stopped),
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
      conversation.once(added);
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
      if (destroyedElsewhere()) {
        return stoppedResult('destroyedElsewhere', 'promise');
      }
      // A released handle, or a chat that shut down, takes no more config.
      if (released || serviceManager.isShutdown) {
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

export { createHandle, chatOf, claimOf };
export type { ChatSDKHandle };
