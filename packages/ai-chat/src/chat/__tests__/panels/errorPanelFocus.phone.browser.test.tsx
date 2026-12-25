/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import {
  type ChatInstance,
  PageObjectId,
  type PublicConfig,
} from '../../../aiChatEntry';
import {
  byTestId,
  contractChat,
  contractElement,
  contractSetup,
  focusHostButton,
} from '../helpers/contract';
import { deep } from '../helpers/browserPanels';
import {
  FOCUS_WAIT,
  HOSTS,
  hasFocus,
  isVisible,
} from '../helpers/browserFocus';

// The phone browser instances load this file as a phone does, so the chat's
// own phone detection sees a phone.

const CONFIG: Partial<PublicConfig> = { messaging: { skipWelcome: true } };

async function mountChat(
  framework: (typeof HOSTS)[number]
): Promise<ChatInstance> {
  const { instance } =
    framework === 'react'
      ? await contractChat(CONFIG)
      : await contractElement('cds-aichat-container', { properties: CONFIG });
  return instance;
}

/** Retry's native button, inside its shadow root. */
const retryButton = () =>
  deep<HTMLElement>(
    '.cds-aichat--catastrophic-error__restart-button'
  )?.shadowRoot?.querySelector('button') ?? null;

const launcher = () => byTestId(PageObjectId.LAUNCHER);
const input = () => byTestId(PageObjectId.INPUT);

describe.each(HOSTS)(
  'the error panel on a phone on the %s host',
  (framework) => {
    contractSetup();

    it('takes focus when the chat opens on it, and leaves the input alone after it closes', async () => {
      const instance = await mountChat(framework);
      focusHostButton();
      await act(async () =>
        instance.updateCatastrophicErrorPanel({
          isOpen: true,
          title: 'Service unavailable',
          bodyText: 'Try again later.',
        })
      );
      await expect.poll(() => isVisible(launcher()), FOCUS_WAIT).toBe(true);
      await userEvent.click(launcher());
      await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);

      await act(async () =>
        instance.updateCatastrophicErrorPanel({ isOpen: false })
      );
      await expect.poll(() => isVisible(input()), FOCUS_WAIT).toBe(true);
      // Long enough for a late focus move to land and open the keyboard.
      await new Promise((resolve) => setTimeout(resolve, 700));
      expect(hasFocus(input())).toBe(false);
    });
  }
);
