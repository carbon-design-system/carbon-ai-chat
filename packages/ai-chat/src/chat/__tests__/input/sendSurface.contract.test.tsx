/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import type { JSONContent } from '@tiptap/core';
import {
  BusEventType,
  ChatInstance,
  MessageSendSource,
  PageObjectId,
  type BusEventPreSend,
  type BusEventSend,
} from '../../../aiChatEntry';
import {
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  getByTestId,
  isDisabled,
  isHidden,
  openChat,
  recordEvents,
  typeText,
} from '../helpers/contract';

/**
 * Types into the plain field, or into the rich editor after loading it, where
 * each newline is a Shift+Enter.
 */
const SURFACES = [
  {
    name: 'plain field',
    type: async (_: ChatInstance, text: string) => typeText(text),
  },
  {
    name: 'rich editor',
    type: async (instance: ChatInstance, text: string) => {
      const editor = await act(async () => instance.input.getEditor());
      await act(async () => {
        text.split('\n').forEach((line, index) => {
          if (index > 0) {
            editor.view.dispatch(
              editor.state.tr.replaceSelectionWith(
                editor.schema.nodes.hardBreak.create()
              )
            );
          }
          if (line) {
            editor.view.dispatch(editor.state.tr.insertText(line));
          }
        });
      });
    },
  },
];

/** Whether the send button reports itself disabled. */
const sendIsDisabled = () => isDisabled(getByTestId(PageObjectId.INPUT_SEND));

describe('public input send surfaces', () => {
  contractSetup();

  it('reports the real home-screen input source, then the message input source after home closes', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await contractChat({
      openChatByDefault: true,
      homescreen: { isOn: true, greeting: 'Instance owner home greeting' },
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const events = recordEvents(mount.instance, [
      BusEventType.PRE_SEND,
      BusEventType.SEND,
    ]);
    try {
      await waitFor(() =>
        expect(mount.instance.state.get().status).toBe('ready')
      );
      expect(isHidden(getByTestId(PageObjectId.HOME_SCREEN_PANEL))).toBe(false);
      await typeText('From the home input');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() => expect(backend.requests).toHaveLength(1));
      expect(backend.requests[0].request.input.text).toBe(
        'From the home input'
      );
      expect(backend.requests[0].options.busEventSend.source).toBe(
        MessageSendSource.HOME_SCREEN_INPUT
      );
      expect(
        events
          .of<BusEventPreSend>(BusEventType.PRE_SEND)
          .map(({ source }) => source)
      ).toEqual([MessageSendSource.HOME_SCREEN_INPUT]);
      expect(
        events.of<BusEventSend>(BusEventType.SEND).map(({ source }) => source)
      ).toEqual([MessageSendSource.HOME_SCREEN_INPUT]);
      await waitFor(() =>
        expect(
          mount.instance.state.get().homeScreenState.isHomeScreenOpen
        ).toBe(false)
      );
      await waitFor(() =>
        expect(mount.instance.state.get().status).toBe('ready')
      );
      await typeText('From the message input');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() => expect(backend.requests).toHaveLength(2));
      expect(backend.requests[1].request.input.text).toBe(
        'From the message input'
      );
      expect(backend.requests[1].options.busEventSend.source).toBe(
        MessageSendSource.MESSAGE_INPUT
      );
      expect(
        events
          .of<BusEventPreSend>(BusEventType.PRE_SEND)
          .map(({ source }) => source)
      ).toEqual([
        MessageSendSource.HOME_SCREEN_INPUT,
        MessageSendSource.MESSAGE_INPUT,
      ]);
      expect(
        events.of<BusEventSend>(BusEventType.SEND).map(({ source }) => source)
      ).toEqual([
        MessageSendSource.HOME_SCREEN_INPUT,
        MessageSendSource.MESSAGE_INPUT,
      ]);
    } finally {
      events.stop();
      await act(async () => mount.unmount());
    }
  });
});

// @covers config.messaging.customSendMessage state.input.rawValue
describe('the built-in input sends text as typed', () => {
  contractSetup();

  it.each(SURFACES)(
    'keeps leading and trailing spaces from the $name',
    async ({ type }) => {
      const { instance, backend } = await openChat();
      await type(instance, '  hi  ');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() => expect(backend.texts()).toEqual(['  hi  ']));
    }
  );

  it.each(SURFACES)(
    'keeps a leading and a trailing line break from the $name',
    async ({ type }) => {
      const { instance, backend } = await openChat();
      await type(instance, '\nhi\n');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() => expect(backend.texts()).toEqual(['\nhi\n']));
    }
  );

  it('sends a rich draft with outer spaces as its display content, untrimmed', async () => {
    const { instance, backend } = await openChat();
    await act(async () => instance.input.getEditor());
    const draft: JSONContent = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: '  first' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'last  ' }] },
      ],
    };
    await act(async () => {
      await instance.input.updateContent(() => draft);
    });
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    expect(backend.requests[0].request.input.text).toBe('  first\n\nlast  ');
    expect(backend.requests[0].request.input.display_content).toEqual(draft);
  });

  it.each(SURFACES)(
    'keeps Send disabled for a whitespace-only draft in the $name',
    async ({ type }) => {
      const { instance, backend } = await openChat();
      await type(instance, ' \n ');
      expect(sendIsDisabled()).toBe(true);
      await click(getByTestId(PageObjectId.INPUT_SEND));
      expect(backend.requests).toHaveLength(0);
    }
  );
});
