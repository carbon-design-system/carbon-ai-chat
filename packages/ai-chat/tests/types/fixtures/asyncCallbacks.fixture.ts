/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The send and history callbacks
 * must return a promise on both config types: an `async` callback, or one that returns a promise,
 * compiles, and one that returns nothing or a plain value doesn't.
 */

import type { ChatSDKConfigMessaging } from '../../../src/sdk/index';
import type { PublicConfig } from '../../../src/serverEntry';

type PublicMessaging = NonNullable<PublicConfig['messaging']>;

declare const socket: WebSocket;

export const publicAsync: PublicMessaging = {
  customSendMessage: async (request) => {
    socket.send(JSON.stringify(request));
  },
  customLoadHistory: async () => [],
};

export const publicReturnsPromise: PublicMessaging = {
  customSendMessage: () => Promise.resolve(),
  customLoadHistory: () => Promise.resolve([]),
};

export const publicReturnsNothing: PublicMessaging = {
  // @ts-expect-error A send callback that returns nothing isn't a promise.
  customSendMessage: (request) => {
    socket.send(JSON.stringify(request));
  },
};

export const publicReturnsVoid: PublicMessaging = {
  // @ts-expect-error A send callback typed to return void isn't a promise.
  customSendMessage: (): void => undefined,
};

export const publicHistoryArray: PublicMessaging = {
  // @ts-expect-error The history callback returns a promise of the items, not the items.
  customLoadHistory: () => [],
};

export const sdkAsync: ChatSDKConfigMessaging = {
  customSendMessage: async (request) => {
    socket.send(JSON.stringify(request));
  },
  customLoadHistory: async () => [],
};

export const sdkReturnsPromise: ChatSDKConfigMessaging = {
  customSendMessage: () => Promise.resolve(),
};

export const sdkReturnsNothing: ChatSDKConfigMessaging = {
  // @ts-expect-error A send callback that returns nothing isn't a promise.
  customSendMessage: (request) => {
    socket.send(JSON.stringify(request));
  },
};

export const sdkReturnsVoid: ChatSDKConfigMessaging = {
  // @ts-expect-error A send callback typed to return void isn't a promise.
  customSendMessage: (): void => undefined,
};

export const sdkHistoryArray: ChatSDKConfigMessaging = {
  // @ts-expect-error The history callback returns a promise of the items, not the items.
  customLoadHistory: () => [],
};
