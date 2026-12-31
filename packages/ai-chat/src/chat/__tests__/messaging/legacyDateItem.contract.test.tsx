/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, waitFor } from '@testing-library/react';

import {
  type BusEventUserDefinedResponse,
  BusEventType,
  type ChatInstance,
  type GenericItem,
} from '../../../aiChatEntry';
import {
  contractChat,
  contractSetup,
  recordEvents,
  responseOf,
  slotted,
} from '../helpers/contract';

/**
 * 2.0 has no date picker. A backend that still sends `date`, or a saved
 * conversation that holds one, reaches the host's user-defined renderer.
 */

const DATE_ITEM = {
  response_type: 'date',
  label: 'Choose a date',
} as unknown as GenericItem;

const ROUTES: [string, (instance: ChatInstance) => Promise<void>][] = [
  [
    'live',
    (instance) =>
      instance.messaging.addMessage(responseOf('r-date', [DATE_ITEM])),
  ],
  [
    'from history',
    (instance) =>
      instance.messaging.insertHistory([
        {
          message: responseOf('r-date', [DATE_ITEM]),
          time: '2026-01-01T00:00:00.000Z',
        },
      ]),
  ],
];

// @covers response-type.user_defined event.userDefinedResponse react.ChatContainer.renderUserDefinedResponse
describe('a 1.x date item', () => {
  contractSetup();

  it.each(ROUTES)(
    'goes to the user-defined renderer when it arrives %s, and what that returns shows',
    async (_route, add) => {
      const render = vi.fn(
        (state: { messageItem?: GenericItem }): React.ReactNode =>
          React.createElement(
            'span',
            null,
            `host ${(state.messageItem as unknown as { label: string }).label}`
          )
      );
      const { instance, host } = await contractChat({
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        renderUserDefinedResponse: render,
      });
      const events = recordEvents(instance, [
        BusEventType.USER_DEFINED_RESPONSE,
      ]);
      await act(() => add(instance));

      await waitFor(() =>
        expect(events.of(BusEventType.USER_DEFINED_RESPONSE)).toHaveLength(1)
      );
      const [event] = events.of<BusEventUserDefinedResponse>(
        BusEventType.USER_DEFINED_RESPONSE
      );
      expect(event.data.message).toMatchObject(DATE_ITEM);
      expect(event.data.fullMessage.id).toBe('r-date');
      await waitFor(() =>
        expect(
          slotted(host, event.data.slot).map((element) => element.textContent)
        ).toEqual(['host Choose a date'])
      );
    }
  );
});
