/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { ButtonItemType, MessageResponseTypes } from '../../../aiChatEntry';
import { byRole, responseOf } from '../helpers/contract';
import { deepAll, isVisible } from '../helpers/browserPanels';
import { emulateReducedMotion } from '../helpers/browserMedia';
import { FOCUS_WAIT, focusSetup, openChat } from '../helpers/browserFocus';

/**
 * What a screen reader hears when one panel covers another and then closes.
 * Each case runs with animation and under reduced motion.
 */

focusSetup();

afterEach(async () => {
  await emulateReducedMotion(null);
});

/**
 * Records each text written to the chat's polite live regions, which clear
 * soon after they speak.
 */
function listen(): string[] {
  const said: string[] = [];
  const last = new Map<Element, string>();
  const observer = new MutationObserver((records) => {
    for (const { target } of records) {
      const region = (
        target instanceof Element ? target : target.parentElement
      )?.closest('[aria-live="polite"]');
      const text = region?.textContent?.trim() ?? '';
      if (region && text !== last.get(region)) {
        last.set(region, text);
        if (text) {
          said.push(text);
        }
      }
    }
  });
  for (const region of deepAll('[aria-live="polite"]')) {
    observer.observe(region, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }
  return said;
}

describe.each(['no-preference', 'reduce'] as const)(
  'an uncovered panel with motion %s',
  (motion) => {
    beforeEach(async () => {
      await emulateReducedMotion(motion);
    });

    it('is announced by name in the chat’s language', async () => {
      const instance = await openChat('react', 'ltr', {
        strings: { panel_shown: 'Back to {panelName}' },
      });
      await act(() =>
        instance.messaging.addMessage(
          responseOf('cover', [
            {
              response_type: MessageResponseTypes.BUTTON,
              button_type: ButtonItemType.SHOW_PANEL,
              label: 'Open details',
              panel: {
                title: 'Contract details',
                body: [
                  {
                    response_type: MessageResponseTypes.TEXT,
                    text: 'Details body',
                  },
                ],
              },
            },
          ])
        )
      );
      await expect
        .poll(() => isVisible(byRole('button', 'Open details')), FOCUS_WAIT)
        .toBe(true);
      const said = listen();
      byRole('button', 'Open details').click();
      await expect
        .poll(() => said.join(' | '), FOCUS_WAIT)
        .toContain('Panel opened');
      await act(async () => {
        instance.updateCatastrophicErrorPanel({ isOpen: true });
      });
      await expect
        .poll(() => said.filter((text) => text === 'Panel opened'), FOCUS_WAIT)
        .toHaveLength(2);
      // The cover reads as an open, never as a close.
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(said.join(' ')).not.toContain('Panel closed');
      await act(async () => {
        instance.updateCatastrophicErrorPanel({ isOpen: false });
      });
      await expect
        .poll(() => said.join(' '), FOCUS_WAIT)
        .toContain('Panel closed Back to Contract details');
      expect(said.join(' ')).not.toMatch(/Back to Contract details.*opened/);
    });
  }
);
