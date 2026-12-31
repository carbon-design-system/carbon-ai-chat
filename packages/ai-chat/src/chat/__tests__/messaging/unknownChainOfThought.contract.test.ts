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
  type BusEventReceive,
  BusEventType,
  type MessageResponse,
} from '../../../aiChatEntry';
import {
  contractChat,
  contractSetup,
  mainPanelText,
  recordEvents,
  responseOf,
  textItem,
} from '../helpers/contract';

const ID = 'old-tool-trace';
const TRACE = [
  {
    title: 'Vector search',
    tool_name: 'semantic_search',
    request: { args: { query: 'user request' } },
    response: { content: ['doc-1'] },
    status: 'success',
  },
];

/** A 1.x reply. A backend or saved history can still send the field. */
const oldReply = () =>
  ({
    ...responseOf(ID, [textItem('Contract answer')]),
    message_options: { chain_of_thought: TRACE },
  }) as MessageResponse;

const traceOf = (message: unknown) =>
  (message as { message_options?: { chain_of_thought?: unknown } })
    ?.message_options?.chain_of_thought;

// @covers instance.messaging.addMessage instance.messaging.insertHistory event.receive state.messages
describe('a message that still carries chain_of_thought', () => {
  contractSetup();

  it.each(['reply', 'saved history'])(
    'shows its answer without the trace, and keeps the field, as a %s',
    async (origin) => {
      const onError = vi.fn();
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const { instance } = await contractChat({
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        onError,
      });
      const recorded = recordEvents(instance, [BusEventType.RECEIVE]);

      await act(() =>
        origin === 'reply'
          ? instance.messaging.addMessage(oldReply())
          : instance.messaging.insertHistory([
              { message: oldReply(), time: '2026-11-02T12:00:00.000Z' },
            ])
      );

      await waitFor(() => expect(mainPanelText()).toContain('Contract answer'));
      expect(mainPanelText()).not.toContain('Vector search');
      expect(mainPanelText()).not.toContain('semantic_search');
      expect(
        traceOf(instance.getState().messages.find(({ id }) => id === ID))
      ).toEqual(TRACE);
      if (origin === 'reply') {
        expect(
          recorded
            .of<BusEventReceive>(BusEventType.RECEIVE)
            .map((event) => traceOf(event.data))
        ).toEqual([TRACE]);
      }
      expect(onError).not.toHaveBeenCalled();
      expect(consoleError).not.toHaveBeenCalled();
    }
  );
});
