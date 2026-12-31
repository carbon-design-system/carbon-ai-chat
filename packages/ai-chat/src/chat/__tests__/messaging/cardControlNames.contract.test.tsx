// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need; Carbon's card renders its control in a shadow root.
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
  byRole,
  click,
  contractChat,
  contractSetup,
  flatParent,
  responseOf,
} from '../helpers/contract';

const IMAGE = 'https://example.com/image.png';

// @covers response-type.button response-type.conversational_search
describe('the button a card draws', () => {
  contractSetup();

  it('is named by the citation text when an expandable citation has no title', async () => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      strings: { conversationalSearch_toggleCitations: 'Show sources' },
    });
    await act(() =>
      instance.messaging.addMessage(
        responseOf('untitled-citation', [
          {
            response_type: MessageResponseTypes.CONVERSATIONAL_SEARCH,
            text: 'An answer.',
            citations: [{ text: 'Untitled cited fact.', search_result_idx: 0 }],
            search_results: [{ body: 'Before. Untitled cited fact. After.' }],
          } as GenericItem,
        ])
      )
    );
    await click(await waitFor(() => byRole('button', 'Show sources')));
    await waitFor(() =>
      expect(allByRole('button', 'Untitled cited fact.')).toHaveLength(1)
    );
  });

  it('has no pressed state for an image choice', async () => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    await act(() =>
      instance.messaging.addMessage(
        responseOf('image-choice', [
          {
            response_type: MessageResponseTypes.BUTTON,
            button_type: ButtonItemType.POST_BACK,
            label: 'Blue',
            value: { input: { text: 'blue' } },
            image_url: IMAGE,
          } as GenericItem,
        ])
      )
    );
    const choice = await waitFor(() => byRole('button', 'Blue'));
    const pressed: Element[] = [];
    for (let node: Node | null = choice; node; node = flatParent(node)) {
      if (node instanceof Element && node.hasAttribute('aria-pressed')) {
        pressed.push(node);
      }
    }
    expect(pressed).toEqual([]);
  });
});
