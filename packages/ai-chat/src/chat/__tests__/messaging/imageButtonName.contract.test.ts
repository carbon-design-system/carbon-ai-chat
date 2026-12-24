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
  ButtonItemType,
  type GenericItem,
  MessageResponseTypes,
} from '../../../aiChatEntry';
import {
  allByRole,
  contractChat,
  contractSetup,
  responseOf,
} from '../helpers/contract';

const IMAGE = 'https://example.com/image.png';

// @covers response-type.button
describe('the accessible name of an image button', () => {
  contractSetup();

  it.each([
    {
      from: 'its label, for show_panel',
      item: {
        button_type: ButtonItemType.SHOW_PANEL,
        label: 'See the blouse',
        alt_text: 'A blouse',
        panel: { title: 'Blouse details', body: [] },
      },
      name: 'See the blouse',
    },
    {
      from: 'its alt text, for show_panel',
      item: {
        button_type: ButtonItemType.SHOW_PANEL,
        alt_text: 'A blouse',
        panel: { title: 'Blouse details', body: [] },
      },
      name: 'A blouse',
    },
    {
      from: "its panel's title as plain text, for show_panel",
      item: {
        button_type: ButtonItemType.SHOW_PANEL,
        panel: { title: '**Blouse** details', body: [] },
      },
      name: 'Blouse details',
    },
    {
      from: 'its label, for custom_event',
      item: {
        button_type: ButtonItemType.CUSTOM_EVENT,
        label: 'Save the blouse',
        alt_text: 'A blouse',
      },
      name: 'Save the blouse',
    },
    {
      from: 'its alt text, for custom_event',
      item: {
        button_type: ButtonItemType.CUSTOM_EVENT,
        alt_text: 'A blouse',
      },
      name: 'A blouse',
    },
  ])('comes from $from', async ({ item, name }) => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    await act(() =>
      instance.messaging.addMessage(
        responseOf('image-button', [
          {
            response_type: MessageResponseTypes.BUTTON,
            image_url: IMAGE,
            ...item,
          } as GenericItem,
        ])
      )
    );
    await waitFor(() => expect(allByRole('button', name)).toHaveLength(1));
  });
});
