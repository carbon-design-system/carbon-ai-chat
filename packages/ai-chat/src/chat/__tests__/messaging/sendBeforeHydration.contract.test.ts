/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  BusEventPreSend,
  BusEventType,
  HistoryItem,
  MessageRequest,
  ViewType,
} from '../../../aiChatEntry';
import {
  ContractDriver,
  WELCOME,
  changeView,
  contractChat,
  contractSetup,
  deferred,
  describeShared,
  fakeBackend,
  finishSend,
  pause,
  recordEvents,
  sendSources,
} from '../helpers/contract';

/**
 * Waits a moment of real time. Handlers use it in place of `pause`, which
 * wraps `act` and would nest it inside the call that fired the handler.
 */
function handlerDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

/** The text of each message in the list, in list order. */
const listedTexts = (chat: ContractDriver) =>
  chat.messages().map((message) => (message as MessageRequest).input?.text);

// @covers instance.messaging.send config.messaging.customSendMessage state.messages
describeShared(
  'sends made before the first hydration finishes',
  (makeDriver) => {
    it('reach customSendMessage and the message list in call order', async () => {
      const chat = await makeDriver();
      let first: Promise<void>;
      let second: Promise<void>;
      await act(async () => {
        first = chat.send('first');
        second = chat.send('second');
      });
      const sentFirst = await chat.backend.next();
      expect(sentFirst.request.input.text).toBe('first');
      expect(listedTexts(chat)).toEqual(['first', 'second']);
      await finishSend({ sent: sentFirst, done: first });
      const sentSecond = await chat.backend.next();
      expect(sentSecond.request.input.text).toBe('second');
      await finishSend({ sent: sentSecond, done: second });
      expect(chat.backend.texts()).toEqual(['first', 'second']);
      expect(listedTexts(chat)).toEqual(['first', 'second']);
      await waitFor(() => expect(chat.status()).toBe('ready'));
    });
  }
);

// @covers instance.messaging.send event.chat:ready config.messaging.customSendMessage
describeShared(
  'a chat:ready handler during a hydration a send started',
  (makeDriver) => {
    it('can await a send, which goes out after the starting send', async () => {
      const chat = await makeDriver();
      let fromReady: Promise<void>;
      const fromReadySent = deferred();
      chat.on({
        type: BusEventType.CHAT_READY,
        handler: async () => {
          fromReady = chat.send('from ready');
          await fromReady;
          fromReadySent.resolve();
        },
      });
      let first: Promise<void>;
      await act(async () => {
        first = chat.send('first');
      });
      const sentFirst = await chat.backend.next();
      expect(sentFirst.request.input.text).toBe('first');
      await finishSend({ sent: sentFirst, done: first });
      const sentFromReady = await chat.backend.next();
      expect(sentFromReady.request.input.text).toBe('from ready');
      await finishSend({ sent: sentFromReady, done: fromReady });
      await act(() => fromReadySent.promise);
      expect(chat.backend.texts()).toEqual(['first', 'from ready']);
    });

    it('that never settles still lets the starting send go out', async () => {
      const chat = await makeDriver();
      const ready = deferred();
      chat.on({
        type: BusEventType.CHAT_READY,
        handler: () => {
          ready.resolve();
          return new Promise<void>(() => {});
        },
      });
      let first: Promise<void>;
      await act(async () => {
        first = chat.send('first');
      });
      await ready.promise;
      const sent = await chat.backend.next();
      expect(sent.request.input.text).toBe('first');
      await finishSend({ sent, done: first });
    });
  }
);

// @covers instance.send event.pre:send config.messaging.customLoadHistory
// @covers config.messaging.customSendMessage export.aiChatEntry.MessageSendSource
describe('a first send that pre:send cancels before the chat has loaded', () => {
  contractSetup();

  it('starts no load, and the next open loads the chat and requests the welcome', async () => {
    const backend = fakeBackend();
    const customLoadHistory = vi.fn(async (): Promise<HistoryItem[]> => []);
    const { instance } = await contractChat({
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory,
      },
    });
    instance.once({
      type: BusEventType.PRE_SEND,
      handler: async (event: BusEventPreSend) => {
        await handlerDelay();
        event.cancel = true;
      },
    });
    const ready = recordEvents(instance, [BusEventType.CHAT_READY]);
    await act(() => instance.messaging.send('first'));
    await pause();
    expect(customLoadHistory).not.toHaveBeenCalled();
    expect(ready.types()).toEqual([]);
    expect(backend.requests).toHaveLength(0);
    expect(instance.state.get().messages).toEqual([]);

    await changeView(instance, ViewType.MAIN_WINDOW);
    const welcome = await backend.next();
    expect(customLoadHistory).toHaveBeenCalledTimes(1);
    expect(sendSources(backend)).toEqual([WELCOME]);
    await act(async () => welcome.resolve());
    await waitFor(() => expect(ready.types()).toEqual(['chat:ready']));
  });
});
