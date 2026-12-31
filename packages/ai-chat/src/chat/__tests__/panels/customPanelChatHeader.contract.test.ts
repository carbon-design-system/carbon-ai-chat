/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { ViewType } from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
} from '../helpers/contract';

/**
 * The chat header over an open default panel. In 2.0, `showChatHeader`
 * replaces 1.x's `hideCloseButton: false`.
 */

const STRINGS = { launcher_isOpen: 'Contract close the chat' };

// @covers instance.customPanels.getPanel().open
describe('showChatHeader on the default panel', () => {
  contractSetup();

  async function openPanel(showChatHeader?: boolean) {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      strings: STRINGS,
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(allByRole('button', STRINGS.launcher_isOpen)).toHaveLength(1);
    await act(async () => {
      await instance.customPanels.getPanel().open({
        title: 'Contract panel',
        disableAnimation: true,
        ...(showChatHeader !== undefined && { showChatHeader }),
      });
    });
    await waitFor(() =>
      expect(allByRole('dialog', 'Contract panel')).toHaveLength(1)
    );
    return instance;
  }

  it('keeps the chat’s close button in reach, and it closes the chat', async () => {
    const instance = await openPanel(true);
    await click(byRole('button', STRINGS.launcher_isOpen));
    await waitFor(() =>
      expect(instance.state.get().viewState.mainWindow).toBe(false)
    );
  });

  it.each([undefined, false])(
    'covers the chat’s close button when it is %s',
    async (showChatHeader) => {
      await openPanel(showChatHeader);
      await waitFor(() =>
        expect(allByRole('button', STRINGS.launcher_isOpen)).toHaveLength(0)
      );
    }
  );
});
