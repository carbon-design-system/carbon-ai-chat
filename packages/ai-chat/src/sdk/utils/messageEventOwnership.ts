/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import cloneDeepWith from 'lodash-es/cloneDeepWith.js';
import isEqual from 'lodash-es/isEqual.js';
import type { BusEventType } from '../../types/events/eventBusTypes';
import type { Message } from '../../types/messaging/Messages';
import type { LocalMessageItem } from '../../types/messaging/LocalMessageItem';
import type { ServiceManager } from '../services/ServiceManager';
import actions from '../store/actions';
import {
  retainMessageCloneOwnership,
  retainLocalCloneOwnership,
} from '../store/messageOwnership';
import { consoleWarn, isDevelopmentBuild } from './miscUtils';

/** The event types each chat has already warned about, keyed by the chat's service manager. */
const warnedEditTypes = new WeakMap<object, Set<string>>();

/**
 * Watches a workspace or slot event's payload while its handlers run. Call the returned
 * function once they finish. If a handler edited the payload, it warns once per event type
 * per chat, in a development build, since 2.0.0 drops these edits. The edit still applies. Receive
 * and human-agent events document their edits, so their paths don't watch. A payload the
 * host passed in, such as a chunk or its own `additionalData`, also warns if the host edits
 * it while the handlers run.
 */
export function watchPayloadEdits(
  serviceManager: ServiceManager,
  type: string,
  payload: unknown
): () => void {
  // With no host handler for the type, nothing can edit the payload, so skip the deep copy.
  // The chat's own slot tracking listens to these types too, but only reads.
  if (
    !isDevelopmentBuild() ||
    warnedEditTypes.get(serviceManager)?.has(type) ||
    serviceManager.eventBus?.hasHostListeners?.(type as BusEventType) === false
  ) {
    return () => {};
  }
  const before = cloneDeep(payload);
  return () => {
    if (isEqual(before, payload)) {
      return;
    }
    let warned = warnedEditTypes.get(serviceManager);
    if (!warned) {
      warned = new Set();
      warnedEditTypes.set(serviceManager, warned);
    }
    if (warned.has(type)) {
      return;
    }
    warned.add(type);
    consoleWarn(
      `A "${type}" handler edited its event data. From 2.0.0 the chat ignores these edits, so call messaging.upsertMessage to change the message, or keep other data in your own state.`
    );
  };
}

/** Keep writable event values separate from snapshots, then accept edits without retaining host aliases. */
export function captureMessageEvent(
  serviceManager: ServiceManager,
  message: Message,
  localItems: Record<string, LocalMessageItem>,
  values?: { message: Message; localItems: Record<string, LocalMessageItem> },
  isCurrent: () => boolean = () => true
) {
  const { store, restartCount } = serviceManager;
  const before = store.getState();
  const working = values ?? cloneDeep({ message, localItems });
  return {
    ...working,
    commit(onMessageCommit?: (message: Message) => void) {
      if (!isCurrent() || restartCount !== serviceManager.restartCount) {
        return;
      }
      let owned: typeof working;
      const own = () => (owned ??= cloneDeep(working));
      let sourceMessageID: string;
      if (
        before.allMessagesByID[message.id] ===
          store.getState().allMessagesByID[(sourceMessageID = message.id)] &&
        !isEqual(message, working.message)
      ) {
        const committedMessage = own().message;
        onMessageCommit?.(committedMessage);
        store.dispatch(
          retainMessageCloneOwnership(
            actions.updateMessage(committedMessage),
            store,
            sourceMessageID
          )
        );
      }
      for (const [id, item] of Object.entries(localItems)) {
        if (!item || !working.localItems[id]) {
          continue;
        }
        if (!isCurrent() || restartCount !== serviceManager.restartCount) {
          return;
        }
        const current = store.getState().allMessageItemsByID[id];
        if (
          before.allMessageItemsByID[id] === current &&
          !isEqual(item, working.localItems[id])
        ) {
          store.dispatch(
            retainLocalCloneOwnership(
              actions.updateLocalMessageItem(own().localItems[id]),
              store,
              id
            )
          );
        } else if (
          current?.item === item.item &&
          !isEqual(item.item, working.localItems[id].item)
        ) {
          store.dispatch(
            retainLocalCloneOwnership(
              actions.updateLocalMessageItem({
                ...current,
                item: own().localItems[id].item,
              }),
              store,
              id
            )
          );
        }
      }
    },
  };
}

/** Retain caller message objects in event items while copying the chat's local metadata. */
export function eventLocalItems(
  storedMessage: object,
  message: object,
  localItems: Record<string, LocalMessageItem>,
  itemPairs: [object, object][] = []
) {
  return cloneDeepWith(
    localItems,
    eventValueMapper(storedMessage, message, itemPairs)
  );
}

/** Capture matching references before a handler can replace a caller field. */
export function eventValueMapper(
  storedMessage: object,
  message: object,
  itemPairs: [object, object][] = []
) {
  const counterparts = new WeakMap<object, object>();
  const pair = (stored: unknown, working: unknown) => {
    if (
      !stored ||
      !working ||
      typeof stored !== 'object' ||
      typeof working !== 'object' ||
      counterparts.has(stored)
    ) {
      return;
    }
    counterparts.set(stored, working);
    Object.keys(stored).forEach((key) =>
      pair(
        (stored as Record<string, unknown>)[key],
        (working as Record<string, unknown>)[key]
      )
    );
  };
  pair(storedMessage, message);
  itemPairs.forEach(([stored, working]) => pair(stored, working));
  return (value: unknown) =>
    value && typeof value === 'object' ? counterparts.get(value) : undefined;
}
