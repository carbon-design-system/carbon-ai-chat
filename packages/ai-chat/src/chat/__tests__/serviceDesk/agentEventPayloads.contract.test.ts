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
  PageObjectId,
  type BusEventHumanAgentPreSend,
  type BusEventHumanAgentPreStartChat,
  type ChatInstance,
  type MessageRequest,
  type MessageResponse,
} from '../../../aiChatEntry';
import {
  click,
  contractChat,
  contractSetup,
  DANA,
  fakeDesk,
  getByTestId,
  inputField,
  mainPanelText,
  typeText,
} from '../helpers/contract';

/** An open chat with a desk plugged in and no welcome. */
async function openDeskChat() {
  const desk = fakeDesk();
  const { instance } = await contractChat({
    openChatByDefault: true,
    serviceDeskFactory: desk.factory,
    messaging: { skipWelcome: true },
  });
  return { desk, instance };
}

/** The same chat, with an agent who joined. */
async function openAgentChat() {
  const opened = await openDeskChat();
  await act(() => opened.instance.serviceDesk.startConversation());
  await act(() => opened.desk.callback().agentJoined(DANA));
  await waitFor(() => expect(inputField().disabled).toBe(false));
  return opened;
}

async function sendFromComposer(text: string) {
  await typeText(text);
  await click(getByTestId(PageObjectId.INPUT_SEND));
}

function storedTexts(instance: ChatInstance) {
  return instance.state
    .get()
    .messages.map((message) => (message as MessageRequest).input?.text)
    .filter((text) => text !== undefined);
}

// @covers event.human_agent:pre:send
describe('a message the user sends to an agent', () => {
  contractSetup();

  it('shows and stores the edits a human_agent:pre:send handler makes after an await', async () => {
    const { desk, instance } = await openAgentChat();
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_SEND,
      handler: async (event: BusEventHumanAgentPreSend) => {
        await Promise.resolve();
        event.data.input.text = 'Edited text';
        // The bubble draws a typed message's display_content before its text.
        delete event.data.input.display_content;
      },
    });
    await sendFromComposer('Typed text');
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    expect(storedTexts(instance)).toEqual(['Edited text']);
    await waitFor(() => expect(mainPanelText()).toContain('Edited text'));
    expect(mainPanelText()).not.toContain('Typed text');
  });
});

// @covers event.human_agent:pre:startChat
describe('the connect message a start gives handlers', () => {
  contractSetup();

  it('is a frozen copy, so an edit never reaches the desk', async () => {
    const { desk, instance } = await openDeskChat();
    const seen: boolean[] = [];
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
      handler: (event: BusEventHumanAgentPreStartChat) => {
        const message = event.message as MessageResponse;
        seen.push(
          Object.isFrozen(message),
          Object.isFrozen(message.output.generic[0]),
          Reflect.set(message, 'id', 'host-id')
        );
      },
    });
    await act(() => instance.serviceDesk.startConversation());
    expect(seen).toEqual([true, true, false]);
    expect(desk.desk.startChat.mock.calls[0][0].id).not.toBe('host-id');
  });
});
