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
  HumanAgentMessageType,
  MessageErrorState,
  MessageResponseTypes,
  PageObjectId,
  type BusEventPreSend,
  type ButtonItem,
  type ChatInstance,
  type MessageRequest,
  type PublicConfig,
} from '../../../aiChatEntry';
import {
  DANA,
  addConnect,
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  fakeDesk,
  getByTestId,
  isDisabled,
  recordEvents,
  responseOf,
  typeText,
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

async function mountChat(
  backend: FakeBackend,
  config: Partial<PublicConfig> = {}
) {
  return contractChat({
    ...config,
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

/** Has an agent join, then types `text` to them. The desk settles the message once `held` does. */
async function sendToAgent(
  text: string,
  held: Promise<void> = Promise.resolve()
) {
  const assistant = fakeBackend({ autoResolve: true });
  const desk = fakeDesk();
  desk.desk.sendMessageToAgent.mockImplementation(() => held);
  const mount = await mountChat(assistant, {
    serviceDeskFactory: desk.factory,
    serviceDesk: { skipConnectHumanAgentCard: true },
  });
  await addConnect(mount.instance);
  await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
  await act(() => desk.callback().agentJoined(DANA));
  await typeText(text);
  await act(async () => {
    getByTestId(PageObjectId.INPUT_SEND).click();
  });
  await waitFor(() =>
    expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
  );
  await waitFor(() => expect(allByRole('heading', text)).toHaveLength(1));
  const [sent] = desk.desk.sendMessageToAgent.mock.calls[0];
  return { mount, desk, sent, assistant };
}

describe('messaging.maskRequest', () => {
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
        mount.instance.messaging.maskRequest('card-request', {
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
        mount.instance.messaging.maskRequest('typed', {
          input: { text: 'Card [hidden]' },
        })
      );
      expect(storedRequest(mount.instance, 'typed').input.text).toBe(
        'Card [hidden]'
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(1);
      expect(allByRole('heading', 'Card [hidden]')).toHaveLength(0);

      await act(() =>
        mount.instance.messaging.maskRequest('typed', {
          input: { display_content: doc('Card [REDACTED]') },
        })
      );
      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(0);

      await act(() =>
        mount.instance.messaging.maskRequest('typed', {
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
        mount.instance.messaging.maskRequest('clicked', {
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
          mount.instance.messaging.maskRequest(
            id,
            edit as Parameters<ChatInstance['messaging']['maskRequest']>[1]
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

  it('updates a message the human agent already has, sending nothing more', async () => {
    const { mount, desk, sent, assistant } = await sendToAgent(
      'Card 4111 1111 1111 1111'
    );
    try {
      await waitFor(() =>
        expect(storedRequest(mount.instance, sent.id).history.error_state).toBe(
          MessageErrorState.NONE
        )
      );
      const events = recordEvents(mount.instance);
      await act(() =>
        mount.instance.messaging.maskRequest(sent.id, {
          input: { text: 'Card [REDACTED]', display_content: null },
        })
      );
      events.stop();

      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(0);
      const stored = storedRequest(mount.instance, sent.id);
      expect(stored.input.text).toBe('Card [REDACTED]');
      expect(stored.input.agent_message_type).toBe(
        HumanAgentMessageType.FROM_USER
      );
      expect(events.typesExcept(BusEventType.STATE_CHANGE)).toEqual([]);
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1);
      expect(assistant.requests).toHaveLength(0);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('keeps an update made while the service desk is still handling the message', async () => {
    let settle: () => void;
    const held = new Promise<void>((resolve) => {
      settle = resolve;
    });
    const { mount, sent } = await sendToAgent('Card 4111 1111 1111 1111', held);
    const events = recordEvents(mount.instance);
    try {
      await act(() =>
        mount.instance.messaging.maskRequest(sent.id, {
          input: { text: 'Card [REDACTED]', display_content: null },
        })
      );
      await act(async () => {
        settle();
      });
      await waitFor(() =>
        expect(events.of(BusEventType.HUMAN_AGENT_SEND)).toHaveLength(1)
      );
      await waitFor(() =>
        expect(storedRequest(mount.instance, sent.id).history.error_state).toBe(
          MessageErrorState.NONE
        )
      );

      const stored = storedRequest(mount.instance, sent.id);
      expect(stored.input.text).toBe('Card [REDACTED]');
      expect(stored.input.display_content).toBeUndefined();
      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(0);
      expect(JSON.stringify(mount.instance.state.get())).not.toContain('4111');
    } finally {
      events.stop();
      await act(async () => mount.unmount());
    }
  });

  it('rejects a file uploaded to a human agent, changing nothing', async () => {
    const { mount, desk } = await sendToAgent('Here is the file');
    try {
      let fileID: string;
      await act(async () => {
        desk.callback().updateCapabilities({ allowFileUploads: true });
      });
      await act(async () => {
        const file = new File(['x'], 'report.txt', { type: 'text/plain' });
        fileID = (await mount.instance.messaging.addFile(file)).id;
      });
      await typeText('Sent with a file');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() =>
        expect(storedRequest(mount.instance, fileID)?.input.text).toBe(
          'report.txt'
        )
      );
      await act(() => desk.callback().setFileUploadStatus(fileID));

      await expect(
        mount.instance.messaging.maskRequest(fileID, {
          input: { text: 'x' },
        })
      ).rejects.toBeInstanceOf(TypeError);
      expect(storedRequest(mount.instance, fileID).input.text).toBe(
        'report.txt'
      );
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
        mount.instance.messaging.maskRequest('queued', {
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
      expect(preSendTexts).toEqual(['Card [REDACTED]']);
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

  it('updates a request while its pre:send handlers run', async () => {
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
      await act(() =>
        mount.instance.messaging.maskRequest('held', {
          input: { text: 'Card [REDACTED]' },
        })
      );
      await act(async () => {
        releasePreSend();
      });
      const sent = await backend.next();
      expect(sent.request.input.text).toBe('Card [REDACTED]');
      await waitFor(() =>
        expect(allByRole('heading', 'Card [REDACTED]')).toHaveLength(1)
      );
      expect(allByRole('heading', 'Card 4111 1111 1111 1111')).toHaveLength(0);
      await act(async () => {
        sent.resolve();
        await done;
      });
      expect(storedRequest(mount.instance, 'held').input.text).toBe(
        'Card [REDACTED]'
      );
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('updates a request while its send handlers run', async () => {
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
        mount.instance.messaging.maskRequest('held-send', {
          input: { text: 'Card [REDACTED]' },
        })
      );
      await act(async () => {
        releasePreSend();
      });
      const sent = await backend.next();
      expect(sent.request.input.text).toBe('Card [REDACTED]');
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
