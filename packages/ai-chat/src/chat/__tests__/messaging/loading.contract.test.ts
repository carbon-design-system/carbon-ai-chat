/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { ChatInstance, MessageResponseTypes } from '../../../aiChatEntry';
import {
  advance,
  contractChat,
  contractSetup,
  fakeBackend,
  finishSend,
  instanceSender,
  startSend,
  textResponse,
} from '../helpers/contract';

/** The two message-loading fields a host reads. */
function loading(instance: ChatInstance) {
  const { isMessageLoadingCounter, isMessageLoadingText } = instance.getState();
  return { counter: isMessageLoadingCounter, text: isMessageLoadingText };
}

/** Runs a host call that changes chat state. */
async function host(call: () => unknown): Promise<void> {
  await act(async () => {
    await call();
  });
}

// @covers instance.updateIsMessageLoadingCounter state.isMessageLoadingCounter
// @covers state.isMessageLoadingText
describe('updateIsMessageLoadingCounter', () => {
  contractSetup();

  async function mount() {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true, customSendMessage: () => undefined },
    });
    return instance;
  }

  it('starts at 0 with no text', async () => {
    const instance = await mount();
    expect(loading(instance)).toEqual({ counter: 0, text: undefined });
  });

  it('counts each increase and shows the text of the latest call', async () => {
    const instance = await mount();
    await host(() =>
      instance.updateIsMessageLoadingCounter('increase', 'Thinking...')
    );
    expect(loading(instance)).toEqual({ counter: 1, text: 'Thinking...' });
    await host(() => instance.updateIsMessageLoadingCounter('increase'));
    expect(loading(instance)).toEqual({ counter: 2, text: undefined });
  });

  it('changes only the text when the direction is undefined', async () => {
    const instance = await mount();
    await host(() =>
      instance.updateIsMessageLoadingCounter('increase', 'Thinking...')
    );
    await host(() =>
      instance.updateIsMessageLoadingCounter(undefined, 'Searching...')
    );
    expect(loading(instance)).toEqual({ counter: 1, text: 'Searching...' });
  });

  it('keeps no text while the counter is 0', async () => {
    const instance = await mount();
    await host(() =>
      instance.updateIsMessageLoadingCounter(undefined, 'Searching...')
    );
    expect(loading(instance)).toEqual({ counter: 0, text: undefined });
  });

  it('decreases by one, clearing the text unless the call passes one', async () => {
    const instance = await mount();
    await host(() => instance.updateIsMessageLoadingCounter('increase'));
    await host(() => instance.updateIsMessageLoadingCounter('increase', 'A'));
    await host(() =>
      instance.updateIsMessageLoadingCounter('decrease', 'Still going')
    );
    expect(loading(instance)).toEqual({ counter: 1, text: 'Still going' });
    await host(() => instance.updateIsMessageLoadingCounter('decrease'));
    expect(loading(instance)).toEqual({ counter: 0, text: undefined });
  });

  // Two floors keep the counter at 0: the instance call ignores a decrease at
  // 0, and the chat's own count never goes below 0. With only the first gone,
  // the second leaves the same state and fires no change, so no public
  // observable tells them apart here. The chat's own floor is pinned on its
  // own in "floors the counter at 0 when a typing pause ends after a reset".
  it('never decreases below 0', async () => {
    const instance = await mount();
    await host(() => instance.updateIsMessageLoadingCounter('decrease'));
    await host(() => instance.updateIsMessageLoadingCounter('increase'));
    expect(loading(instance).counter).toBe(1);
  });

  it('resets the counter to 0 and clears the text', async () => {
    const instance = await mount();
    await host(() => instance.updateIsMessageLoadingCounter('increase', 'A'));
    await host(() => instance.updateIsMessageLoadingCounter('increase', 'B'));
    await host(() => instance.updateIsMessageLoadingCounter('reset'));
    expect(loading(instance)).toEqual({ counter: 0, text: undefined });
  });

  it('leaves the conversation status alone', async () => {
    const instance = await mount();
    await host(() => instance.updateIsMessageLoadingCounter('increase'));
    expect(instance.getState().status).toBe('ready');
  });
});

// @covers config.messaging.customSendMessage instance.messaging.addMessage
// @covers instance.updateIsMessageLoadingCounter state.isMessageLoadingCounter
describe('the message-loading counter during a send', () => {
  contractSetup();

  /** Mounts, fakes the timers, and starts a send the backend holds open. */
  async function pendingSend() {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    vi.useFakeTimers();
    const started = await startSend(instanceSender(instance, backend), 'hello');
    return { instance, started };
  }

  it('stays at 0 on its own, however long the reply takes', async () => {
    const { instance, started } = await pendingSend();
    await advance(24 * 60 * 60 * 1000);
    expect(loading(instance).counter).toBe(0);
    await finishSend(started);
    expect(loading(instance).counter).toBe(0);
  });

  it("keeps the host's count when a response arrives and the send settles", async () => {
    const { instance, started } = await pendingSend();
    await host(() => instance.updateIsMessageLoadingCounter('increase', 'A'));
    await host(() =>
      instance.messaging.addMessage(
        textResponse('hi', 'r1', { request_id: started.sent.request.id })
      )
    );
    await finishSend(started);
    expect(loading(instance)).toEqual({ counter: 1, text: 'A' });
    await host(() => instance.updateIsMessageLoadingCounter('decrease'));
    expect(loading(instance).counter).toBe(0);
  });

  it('floors the counter at 0 when a typing pause ends after a reset', async () => {
    const { instance, started } = await pendingSend();
    await host(() =>
      instance.messaging.addMessage({
        id: 'r1',
        request_id: started.sent.request.id,
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.PAUSE,
              typing: true,
              time: 1000,
            },
          ],
        },
      })
    );
    expect(loading(instance).counter).toBe(1);
    await host(() => instance.updateIsMessageLoadingCounter('reset'));
    await advance(1000);
    expect(loading(instance).counter).toBe(0);
    await finishSend(started);
  });
});

// @covers instance.messaging.restartConversation
// @covers instance.messaging.clearConversation
// @covers instance.updateIsMessageLoadingCounter state.isMessageLoadingCounter
describe('restart and the message-loading counter', () => {
  contractSetup();

  it.each(['restartConversation', 'clearConversation'] as const)(
    'clears a host-set counter on %s',
    async (action) => {
      const { instance } = await contractChat({
        messaging: { skipWelcome: true, customSendMessage: () => undefined },
      });
      await host(() => instance.updateIsMessageLoadingCounter('increase', 'A'));
      await host(() => instance.messaging[action]());
      expect(loading(instance)).toEqual({ counter: 0, text: undefined });
    }
  );

  it("keeps the new welcome's count when the restarted send lowers its own", async () => {
    let welcomes = 0;
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        // Raises the counter while it waits, and lowers it when it ends.
        customSendMessage: async (request, { signal }, chat) => {
          if (request.history?.is_welcome_request && !welcomes++) {
            return;
          }
          chat.updateIsMessageLoadingCounter('increase');
          try {
            await new Promise<void>((_resolve, reject) => {
              signal.addEventListener('abort', () =>
                reject(new Error('aborted'))
              );
            });
          } finally {
            chat.updateIsMessageLoadingCounter('decrease');
          }
        },
      },
    });
    await waitFor(() => expect(instance.getState().status).toBe('ready'));
    await host(() => {
      void instance.messaging.send('hello');
    });
    await waitFor(() => expect(loading(instance).counter).toBe(1));
    let restarted: Promise<void>;
    await host(() => {
      restarted = instance.messaging.restartConversation();
    });
    await waitFor(() => expect(welcomes).toBe(2));
    expect(loading(instance).counter).toBe(1);
    // Ends the held welcome, so the restart settles.
    await host(() => instance.messaging.stop());
    await restarted;
    expect(loading(instance).counter).toBe(0);
  });
});

// @covers instance.updateIsChatLoadingCounter state.isHydratingCounter
// @covers state.status
describe('updateIsChatLoadingCounter', () => {
  contractSetup();

  async function mount() {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true, customSendMessage: () => undefined },
    });
    return instance;
  }

  const hydrating = (instance: ChatInstance) =>
    instance.getState().isHydratingCounter;

  it('counts increases and decreases in isHydratingCounter', async () => {
    const instance = await mount();
    expect(hydrating(instance)).toBe(0);
    await host(() => instance.updateIsChatLoadingCounter('increase'));
    await host(() => instance.updateIsChatLoadingCounter('increase'));
    expect(hydrating(instance)).toBe(2);
    await host(() => instance.updateIsChatLoadingCounter('decrease'));
    expect(hydrating(instance)).toBe(1);
  });

  // As with the message-loading counter, the instance call's floor and the
  // chat's own floor leave the same state, so this test needs both gone to
  // fail. The chat's own floor is pinned on its own in "floors the counter at
  // 0 when the chat's own loading ends after a reset".
  it('never decreases below 0', async () => {
    const instance = await mount();
    await host(() => instance.updateIsChatLoadingCounter('decrease'));
    await host(() => instance.updateIsChatLoadingCounter('increase'));
    expect(hydrating(instance)).toBe(1);
  });

  it("floors the counter at 0 when the chat's own loading ends after a reset", async () => {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    // The chat counts itself loading until its welcome request settles.
    const welcome = await backend.next();
    expect(hydrating(instance)).toBe(1);
    await host(() => instance.updateIsChatLoadingCounter('reset'));
    await host(() => welcome.resolve());
    await waitFor(() => expect(instance.getState().status).toBe('ready'));
    expect(hydrating(instance)).toBe(0);
  });

  it('leaves status ready while the counter is above 0', async () => {
    const instance = await mount();
    await host(() => instance.updateIsChatLoadingCounter('increase'));
    expect(hydrating(instance)).toBe(1);
    // Only the chat's own hydration sets `loading`.
    expect(instance.getState().status).toBe('ready');
  });

  it("resets the chat-loading counter to 0 on 'reset', and leaves the message-loading one", async () => {
    const instance = await mount();
    await host(() => instance.updateIsChatLoadingCounter('increase'));
    await host(() => instance.updateIsChatLoadingCounter('increase'));
    await host(() => instance.updateIsMessageLoadingCounter('increase', 'A'));
    await host(() => instance.updateIsChatLoadingCounter('reset'));
    expect(hydrating(instance)).toBe(0);
    expect(loading(instance)).toEqual({ counter: 1, text: 'A' });
  });
});
