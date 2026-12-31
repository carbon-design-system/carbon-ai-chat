/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import {
  BusEventType,
  HumanAgentMessageType,
  type BusEventHumanAgentPreReceive,
  type MessageResponse,
} from '../../../aiChatEntry';
import {
  DANA,
  contractChat,
  contractSetup,
  fakeDesk,
  outputTexts,
  recordEvents,
} from '../helpers/contract';

// @covers event.human_agent:pre:receive event.human_agent:receive state.messages
describe('hiding a human-agent status note', () => {
  contractSetup();

  it('keeps the agent-joined note out when a pre:receive handler cancels it, and still connects', async () => {
    const desk = fakeDesk({ reconnect: () => Promise.resolve(true) });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      serviceDeskFactory: desk.factory,
    });
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      handler: (event: BusEventHumanAgentPreReceive) => {
        event.cancel = event.data.output.generic.some(
          (item) =>
            item.agent_message_type === HumanAgentMessageType.HUMAN_AGENT_JOINED
        );
      },
    });
    const events = recordEvents(instance, [BusEventType.HUMAN_AGENT_RECEIVE]);
    await act(async () => {
      await instance.serviceDesk.startConversation();
      await desk.callback().agentJoined(DANA);
    });
    expect(instance.state.get().humanAgent.isConnected).toBe(true);
    expect(instance.state.get().messages).toEqual([]);
    expect(events.types()).toEqual([]);

    await act(() => desk.callback().sendMessageToUser('Hi, I am Dana'));
    const messages = instance.state.get().messages as MessageResponse[];
    expect(messages.flatMap(outputTexts)).toEqual(['Hi, I am Dana']);
  });
});
