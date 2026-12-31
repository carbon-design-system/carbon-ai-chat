// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need.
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
  BusEventType,
  ButtonItemType,
  MessageResponseTypes,
  type BusEventPreSend,
  type ButtonItem,
  type ChatInstance,
  type MessageRequest,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  isDisabled,
  recordEvents,
  responseOf,
  type FakeBackend,
} from '../helpers/contract';

function approveButton(): ButtonItem {
  return {
    response_type: MessageResponseTypes.BUTTON,
    button_type: ButtonItemType.POST_BACK,
    label: 'Approve',
    value: { input: { text: 'approve' } },
  };
}

function doc(text: string): MessageRequest['input']['display_content'] {
  return {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function storedRequest(instance: ChatInstance, id: string) {
  return instance
    .getState()
    .messages.find((message) => message.id === id) as MessageRequest;
}

async function mountChat(backend: FakeBackend) {
  return contractChat({
    openChatByDefault: true,
    messaging: {
      skipWelcome: true,
      messageTimeoutSecs: 0,
      messageLoadingIndicatorTimeoutSecs: 0,
      customSendMessage: backend.customSendMessage,
    },
  });
}

/** Sends a message and waits for `customSendMessage` to get it. */
async function sendAndWait(
  instance: ChatInstance,
  backend: FakeBackend,
  message: MessageRequest
) {
  let done: Promise<void>;
  await act(async () => {
    done = instance.send(message);
  });
  const sent = await backend.next();
  return { sent, done };
}

describe('messaging.updateRequest', () => {
  contractSetup();

  it('updates a running turn in place, firing nothing and leaving the reply live', async () => {
    const backend = fakeBackend();
    const mount = await mountChat(backend);
    try {
      const { sent, done } = await sendAndWait(mount.instance, backend, {
        id: 'card-request',
        input: { text: 'My card is 4111 1111 1111 1111' },
      });
      await act(() =>
        mount.instance.messaging.addMessage({
          ...responseOf('card-reply', [approveButton()]),
          request_id: 'card-request',
        })
      );
      const approve = await waitFor(() => byRole('button', 'Approve'));
      expect(isDisabled(approve)).toBe(false);

      const events = recordEvents(mount.instance);
      await act(() =>
        mount.instance.messaging.updateRequest('card-request', {
          input: { text: 'My card is [REDACTED]' },
        })
      );
      events.stop();

      await waitFor(() =>
        expect(allByRole('heading', 'My card is [REDACTED]')).toHaveLength(1)
      );
      expect(
        allByRole('heading', 'My card is 4111 1111 1111 1111')
      ).toHaveLength(0);
      expect(storedRequest(mount.instance, 'card-request').input.text).toBe(
        'My card is [REDACTED]'
      );
      const requestItem = mount.instance.state
        .get()
        .messageItems.find((entry) => entry.messageID === 'card-request');
      expect(requestItem.item).toMatchObject({ text: 'My card is [REDACTED]' });
      // The public state changed, so the deprecated state:change still reports it.
      expect(events.typesExcept(BusEventType.STATE_CHANGE)).toEqual([]);
      expect(backend.requests).toHaveLength(1);

      await act(async () => {
        sent.resolve();
        await done;
      });
      expect(isDisabled(approve)).toBe(false);
      await click(approve);
      const next = await backend.next();
      expect(next.request.input.text).toBe('approve');
      next.resolve();
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('shows display content on a typed message, and text once display content is removed', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await mountChat(backend);
    try {
      await act(() =>
        mount.instance.send({
          id: 'typed',
          input: {
            text: 'Card 4111 1111 1111 1111',
            display_content: doc('Card 4111 1111 1111 1111'),
          },
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(1)
      );

      // Text alone changes what's stored and sent, not the bubble.
      await act(() =>
        mount.instance.messaging.updateRequest('typed', {
          input: { text: 'Card [hidden]' },
        })
      );
      expect(storedRequest(mount.instance, 'typed').input.text).toBe(
        'Card [hidden]'
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(1);
      expect(allByRole('heading', 'Card [hidden]')).toHaveLength(0);

      await act(() =>
        mount.instance.messaging.updateRequest('typed', {
          input: { display_content: doc('Card [REDACTED]') },
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(0);

      await act(() =>
        mount.instance.messaging.updateRequest('typed', {
          input: { text: 'redacted', display_content: null },
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'redacted')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(0);
      expect(
        storedRequest(mount.instance, 'typed').input.display_content
      ).toBeUndefined();
      expect(backend.requests).toHaveLength(1);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('leaves a button click showing its label', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await mountChat(backend);
    try {
      await act(() =>
        mount.instance.send({
          id: 'clicked',
          input: { text: 'card-4111' },
          history: { label: 'Use card 4111' },
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'Use card 4111')).toHaveLength(1)
      );
      await act(() =>
        mount.instance.messaging.updateRequest('clicked', {
          input: { text: 'card-redacted' },
        })
      );
      const stored = storedRequest(mount.instance, 'clicked');
      expect(stored.input.text).toBe('card-redacted');
      expect(stored.history.label).toBe('Use card 4111');
      expect(allByRole('heading', 'Use card 4111')).toHaveLength(1);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('rejects an unknown ID, a response ID, or a field it cannot change, changing nothing', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await mountChat(backend);
    try {
      await act(() =>
        mount.instance.send({ id: 'kept', input: { text: 'Keep me' } })
      );
      await act(() =>
        mount.instance.messaging.addMessage({
          ...responseOf('a-response', [
            { response_type: MessageResponseTypes.TEXT, text: 'Reply' },
          ]),
          request_id: 'kept',
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'Keep me')).toHaveLength(1)
      );
      const before = JSON.stringify(mount.instance.getState().messages);
      const events = recordEvents(mount.instance);

      const attempts: [string, unknown][] = [
        ['unknown', { input: { text: 'x' } }],
        ['a-response', { input: { text: 'x' } }],
        ['kept', { input: { text: 'x', message_type: 'text' } }],
        ['kept', { id: 'other', input: { text: 'x' } }],
        ['kept', { history: { label: 'x' } }],
        ['kept', { input: { text: 5 } }],
        ['kept', null],
      ];
      for (const [id, edit] of attempts) {
        await expect(
          mount.instance.messaging.updateRequest(
            id,
            edit as Parameters<ChatInstance['messaging']['updateRequest']>[1]
          )
        ).rejects.toBeInstanceOf(TypeError);
      }

      events.stop();
      expect(events.types()).toEqual([]);
      expect(JSON.stringify(mount.instance.getState().messages)).toBe(before);
      expect(allByRole('heading', 'Keep me')).toHaveLength(1);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('updates a queued request, so customSendMessage receives the update', async () => {
    const backend = fakeBackend();
    const mount = await mountChat(backend);
    try {
      const first = await sendAndWait(mount.instance, backend, {
        id: 'first',
        input: { text: 'First' },
      });
      let queued: Promise<void>;
      await act(async () => {
        queued = mount.instance.send({
          id: 'queued',
          input: { text: 'Card 4111 1111 1111 1111' },
        });
      });
      await waitFor(() =>
        expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(1)
      );

      const preSendTexts: string[] = [];
      mount.instance.on({
        type: BusEventType.PRE_SEND,
        handler: (event: BusEventPreSend) => {
          preSendTexts.push(event.data.input.text);
        },
      });
      await act(() =>
        mount.instance.messaging.updateRequest('queued', {
          input: { text: 'Card [REDACTED]' },
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(backend.requests).toHaveLength(1);

      await act(async () => {
        first.sent.resolve();
        await first.done;
      });
      const second = await backend.next();
      expect(second.request.id).toBe('queued');
      expect(second.request.input.text).toBe('Card [REDACTED]');
      // pre:send ran when the request was queued, before this handler was added.
      expect(preSendTexts).toEqual([]);
      await act(async () => {
        second.resolve();
        await queued;
      });
      expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1);
      expect(storedRequest(mount.instance, 'queued').input.text).toBe(
        'Card [REDACTED]'
      );
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('rejects a request whose pre:send handlers still run', async () => {
    const backend = fakeBackend();
    const mount = await mountChat(backend);
    let releasePreSend: () => void;
    const preSendHeld = new Promise<void>((resolve) => {
      releasePreSend = resolve;
    });
    let preSendStarted: () => void;
    const started = new Promise<void>((resolve) => {
      preSendStarted = resolve;
    });
    mount.instance.on({
      type: BusEventType.PRE_SEND,
      handler: async () => {
        preSendStarted();
        await preSendHeld;
      },
    });
    try {
      let done: Promise<void>;
      await act(async () => {
        done = mount.instance.send({
          id: 'held',
          input: { text: 'Card 4111 1111 1111 1111' },
        });
      });
      await started;
      // The request reaches the store only after its pre:send handlers finish.
      await expect(
        (async () =>
          mount.instance.messaging.updateRequest('held', {
            input: { text: 'Card [REDACTED]' },
          }))()
      ).rejects.toThrow(TypeError);
      await act(async () => {
        releasePreSend();
      });
      const sent = await backend.next();
      expect(sent.request.input.text).toBe('Card 4111 1111 1111 1111');
      await act(async () => {
        sent.resolve();
        await done;
      });
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('updates a request while its send handlers run, after it went out', async () => {
    const backend = fakeBackend();
    const mount = await mountChat(backend);
    let releasePreSend: () => void;
    const preSendHeld = new Promise<void>((resolve) => {
      releasePreSend = resolve;
    });
    let preSendStarted: () => void;
    const started = new Promise<void>((resolve) => {
      preSendStarted = resolve;
    });
    mount.instance.on({
      type: BusEventType.SEND,
      handler: async () => {
        preSendStarted();
        await preSendHeld;
      },
    });
    try {
      let done: Promise<void>;
      await act(async () => {
        done = mount.instance.send({
          id: 'held-send',
          input: { text: 'Card 4111 1111 1111 1111' },
        });
      });
      await started;
      await act(() =>
        mount.instance.messaging.updateRequest('held-send', {
          input: { text: 'Card [REDACTED]' },
        })
      );
      await act(async () => {
        releasePreSend();
      });
      // Nothing waits for send handlers, so the request already went out unchanged.
      const sent = await backend.next();
      expect(sent.request.input.text).toBe('Card 4111 1111 1111 1111');
      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(0);
      await act(async () => {
        sent.resolve();
        await done;
      });
      expect(storedRequest(mount.instance, 'held-send').input.text).toBe(
        'Card [REDACTED]'
      );
    } finally {
      await act(async () => mount.unmount());
    }
  });
});
