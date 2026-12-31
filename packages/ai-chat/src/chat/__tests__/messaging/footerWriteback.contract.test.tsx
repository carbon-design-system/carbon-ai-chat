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
  BusEventType,
  MessageResponseTypes,
  MessageState,
  type BusEventCustomFooterSlot,
  type MessageResponse,
  type TextItem,
} from '../../../aiChatEntry';
import {
  contractChat,
  contractSetup,
  mainPanelText,
  slotted,
} from '../helpers/contract';

describe('public custom footer writeback', () => {
  contractSetup();

  it('ignores footer item and full-message edits, and still shows what the host renders into the slot', async () => {
    const { instance, host, unmount } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      renderCustomMessageFooter: (slotName: string): React.ReactNode =>
        React.createElement('span', null, `host footer ${slotName}`),
    });
    const response: MessageResponse = {
      id: 'footer-writeback',
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.TEXT,
            text: 'First before',
            message_item_options: {
              custom_footer_slot: { is_on: true, slot_name: 'writable-footer' },
            },
          },
          { response_type: MessageResponseTypes.TEXT, text: 'Second before' },
        ],
      },
    };
    const editErrors: unknown[] = [];
    const handler = (event: BusEventCustomFooterSlot) => {
      expect(Object.isFrozen(event.data.message)).toBe(true);
      expect(Object.isFrozen(event.data.messageItem)).toBe(true);
      for (const edit of [
        () => {
          (event.data.messageItem as TextItem).text = 'Footer item edit';
        },
        () => {
          (event.data.message.output.generic[1] as TextItem).text =
            'Footer message edit';
        },
      ]) {
        try {
          edit();
        } catch (error) {
          editErrors.push(error);
        }
      }
    };
    const listener = { type: BusEventType.CUSTOM_FOOTER_SLOT, handler };
    instance.on(listener);
    try {
      await act(() =>
        instance.messaging.upsertMessage(
          response.id,
          MessageState.STREAMING,
          () => response
        )
      );
      expect(editErrors).toHaveLength(2);
      editErrors.forEach((error) => expect(error).toBeInstanceOf(TypeError));
      expect(
        instance.state.get().messages.find((item) => item.id === response.id)
      ).toMatchObject({
        output: {
          generic: [{ text: 'First before' }, { text: 'Second before' }],
        },
      });
      expect(response.output.generic).toMatchObject([
        { text: 'First before' },
        { text: 'Second before' },
      ]);
      await waitFor(() => {
        expect(mainPanelText()).toContain('First before');
        expect(
          slotted(host, 'writable-footer').map((element) => element.textContent)
        ).toEqual(['host footer writable-footer']);
      });
      expect(mainPanelText()).not.toContain('Footer item edit');
    } finally {
      instance.off(listener);
      await act(async () => unmount());
    }
  });
});
