/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. Every line must compile, and every
 * `@ts-expect-error` must fail to. A handler subscribed to one event type receives that event's payload,
 * and code written against the wide `BusEvent` handler still compiles.
 */

import {
  BusEventType,
  type BusEvent,
  type BusEventFeedback,
  type BusEventMap,
  type BusEventReceive,
  type BusEventSend,
  type ChatInstance,
  type EventBusHandler,
  type EventHandlers,
  type EventSubscription,
  type TypeAndHandler,
} from '../../../src/serverEntry';
import type {
  ChatSDKEventMap,
  ChatSDKEventSubscription,
  ChatSDKEventType,
  ChatSDKInstance,
} from '../../../src/sdk/index';

declare const chat: ChatInstance;
declare const sdk: ChatSDKInstance;
declare const anyType: BusEventType;
declare const wide: TypeAndHandler;
declare const wideList: TypeAndHandler[];

type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

// Every event type has a payload in the map.
export const mapCoversEveryEvent: Equals<
  Exclude<BusEventType, keyof BusEventMap>,
  never
> = true;
// The SDK map has exactly the conversation events.
export const sdkMapKeys: Equals<keyof ChatSDKEventMap, ChatSDKEventType> = true;
// Each payload's type field accepts its key, so no entry points at another event's payload. The check
// can't see entries whose payload doesn't narrow type, so feedback is pinned exactly below.
export const mapEntriesMatch: Record<BusEventType, true> = {} as {
  [K in BusEventType]: K extends BusEventMap[K]['type'] ? true : false;
};

export const feedbackEntry: Equals<
  BusEventMap[BusEventType.FEEDBACK],
  BusEventFeedback
> = true;

// A handler for one event type reads that event's payload with no cast.
chat.on({
  type: BusEventType.RECEIVE,
  handler: (event) => {
    const id: string | undefined = event.data.id;
    return id;
  },
});
chat.once({
  type: BusEventType.VIEW_CHANGE,
  handler: (event) => event.newViewState.mainWindow,
});
chat.on({ type: BusEventType.FEEDBACK, handler: (event) => event.isPositive });

chat.on({
  type: BusEventType.RECEIVE,
  // @ts-expect-error A receive payload is not a send payload, so the wrong cast fails.
  handler: (event) => (event as BusEventSend).data,
});
chat.on({
  type: BusEventType.RECEIVE,
  // @ts-expect-error A receive payload has no newViewState.
  handler: (event) => event.newViewState,
});

chat.on({
  type: BusEventType.RECEIVE,
  // @ts-expect-error A handler annotated for another event fails.
  handler: (event: BusEventSend) => event.data,
});
chat.once({
  type: BusEventType.RECEIVE,
  // @ts-expect-error once types its handler the same way.
  handler: (event: BusEventSend) => event.data,
});

// off takes the same typed handler that on took.
const onReceive: EventBusHandler<BusEventReceive> = (event) => event.data;
chat.on({ type: BusEventType.RECEIVE, handler: onReceive });
chat.off({ type: BusEventType.RECEIVE, handler: onReceive });
// @ts-expect-error A receive handler can't be removed from send; it was never added there.
chat.off({ type: BusEventType.SEND, handler: onReceive });

// The SDK instance types its handlers from its own map, with the conversation as the instance.
sdk.on({
  type: BusEventType.RECEIVE,
  handler: (event, instance) => {
    const conversation: ChatSDKInstance = instance;
    return [event.data.id, conversation];
  },
});
sdk.once({
  type: BusEventType.HISTORY_BEGIN,
  handler: (event) => event.messages,
});
const sdkReceive: ChatSDKEventSubscription<BusEventType.RECEIVE> = {
  type: BusEventType.RECEIVE,
  handler: (event) => event.data.id,
};
sdk.on(sdkReceive).off(sdkReceive);
// A prebuilt chat accepts the same subscription, so it works wherever SDK code expects a conversation.
chat.on(sdkReceive);

// Each JSDoc example on on and off, as written there.
chat
  .on({
    type: BusEventType.RECEIVE,
    handler: (event) => console.log(event.data),
  })
  .on({
    type: BusEventType.VIEW_CHANGE,
    handler: (event) => console.log(event.newViewState),
  });
const sdkOnReceive = (event: BusEventReceive) => console.log(event.data.id);
sdk.on({ type: BusEventType.RECEIVE, handler: sdkOnReceive });
sdk.off({ type: BusEventType.RECEIVE, handler: sdkOnReceive });

// Handlers written against the wide event type still compile.
chat.on({ type: BusEventType.RECEIVE, handler: (event: BusEvent) => event });
const wideHandler: EventBusHandler = (event) => event.type;
chat.on({ type: BusEventType.RECEIVE, handler: wideHandler });
chat.once({ type: BusEventType.RECEIVE, handler: () => undefined });
chat.on(wide).off(wide).once(wide);
chat.on(wideList).off(wideList).once(wideList);
chat.on({ type: anyType, handler: (event) => event.type });

// Arrays keep the wide handler type, including arrays that mix stored and inline subscriptions.
chat.on([
  { type: BusEventType.RECEIVE, handler: (event) => event.type },
  { type: BusEventType.VIEW_CHANGE, handler: (event: BusEvent) => event },
]);
chat.on([wide, { type: BusEventType.RECEIVE, handler: (event) => event.type }]);
chat.on([
  { type: anyType, handler: (event) => event.type },
  { type: BusEventType.RECEIVE, handler: (event) => event.type },
]);
const typedReceive: EventSubscription<BusEventType.RECEIVE> = {
  type: BusEventType.RECEIVE,
  handler: (event) => event.data,
};
chat.on(typedReceive);

// sdkTypes.test.ts checks this probe, because the package tsconfig compiles this fixture with
// strictFunctionTypes off, where it would fit. Under strict, a typed subscription doesn't fit an array,
// whose handlers receive any event.
export type TypedListProbe = EventSubscription<BusEventType.RECEIVE>[];
export type WideListProbe = TypeAndHandler[];

// A host wrapper that forwards what it was given.
export function forward(handlers: TypeAndHandler | TypeAndHandler[]) {
  return chat.on(handlers).off(handlers);
}
// A host helper generic in the event type.
export function subscribe<T extends BusEventType>(
  type: T,
  handler: EventBusHandler
) {
  chat.on({ type, handler });
}

// Parameters still accepts what 1.x passed.
export const parameters: Parameters<ChatInstance['on']>[0][] = [wide, wideList];
export const wideDefault: Equals<
  TypeAndHandler['handler'],
  EventBusHandler<BusEvent, ChatInstance>
> = true;

// A host mock whose methods take their parameter type from the instance still compiles.
export const mock: Pick<ChatInstance, 'on' | 'off' | 'once'> = {
  on: (handlers) => chat.on(handlers),
  off: (handlers) => chat.off(handlers),
  once: (handlers) => chat.once(handlers),
};
export const sdkMock: Pick<ChatSDKInstance, 'on' | 'off' | 'once'> = {
  on: (handlers) => sdk.on(handlers),
  off: (handlers) => sdk.off(handlers),
  once: (handlers) => sdk.once(handlers),
};

// A prebuilt chat is still EventHandlers.
export const asEventHandlers: EventHandlers = chat;
