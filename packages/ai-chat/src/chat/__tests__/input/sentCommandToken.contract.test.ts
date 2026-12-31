/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { PageObjectID, type SuggestionItem } from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractSetup,
  getByTestId,
  isShownWithin,
  openChat,
} from '../helpers/contract';

const SUMMARIZE: SuggestionItem = { id: 'sum', label: 'Summarize' };

/** The custom chips that show in the main panel. */
function sentChips(): HTMLElement[] {
  const panel = getByTestId(PageObjectID.MAIN_PANEL);
  return allByRole('img', 'Command Summarize').filter((element) =>
    isShownWithin(element, panel)
  );
}

// @covers config.promptLine.command
describe('command chips in a sent message', () => {
  contractSetup();

  it('draws a chip with the renderCustomToken the input used', async () => {
    const { instance, backend } = await openChat({
      promptLine: {
        command: {
          trigger: '/',
          items: [SUMMARIZE],
          renderCustomToken: (item) => {
            const chip = document.createElement('span');
            chip.setAttribute('role', 'img');
            chip.setAttribute('aria-label', `Command ${item.label}`);
            return chip;
          },
        },
      },
    });
    const editor = await act(async () => instance.input.getEditor());
    await act(async () => {
      editor.commands.focus();
      editor.commands.insertContent('/su');
    });
    await waitFor(() =>
      expect(allByRole('option', 'Summarize')).toHaveLength(1)
    );
    await click(byRole('option', 'Summarize'));
    // The input draws the custom chip; the main panel shows no message yet.
    await waitFor(() =>
      expect(allByRole('img', 'Command Summarize')).toHaveLength(1)
    );
    expect(sentChips()).toHaveLength(0);

    await act(async () => getByTestId(PageObjectID.INPUT_SEND).click());
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    await waitFor(() => expect(sentChips()).toHaveLength(1));
  });
});
