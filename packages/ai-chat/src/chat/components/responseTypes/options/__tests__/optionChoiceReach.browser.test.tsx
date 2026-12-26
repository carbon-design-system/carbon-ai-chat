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
  MessageResponseTypes,
  OptionItemPreference,
  type PublicConfig,
} from '../../../../../aiChatEntry';
import { fakeBackend } from '../../../../__tests__/helpers/contract';
import { deepAll } from '../../../../__tests__/helpers/browserPanels';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  openChat,
} from '../../../../__tests__/helpers/browserFocus';

const LABELS = ['First', 'Second', 'Third'];

/** The native buttons of the option list, in order. */
const buttons = () =>
  deepAll<HTMLElement>('cds-aichat-button[is-quick-action]').map((host) =>
    host.shadowRoot.querySelector('button')
  );

interface OptionState {
  pressed: string | null;
  unavailable: boolean;
}

/** What each option tells assistive technology. */
const states = (): OptionState[] =>
  buttons().map((button) => ({
    pressed: button.getAttribute('aria-pressed'),
    unavailable: button.disabled || button.ariaDisabled === 'true',
  }));

/** Opens the chat with an option list as its latest message. */
async function openWithOptions(
  host: (typeof HOSTS)[number],
  silent: boolean,
  config: Partial<PublicConfig> = {}
): Promise<ChatInstance> {
  const instance = await openChat(host, 'ltr', config);
  await act(async () =>
    instance.messaging.addMessage({
      id: 'options',
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.OPTION,
            title: 'Pick one',
            preference: OptionItemPreference.BUTTON,
            options: LABELS.map((label) => ({
              label,
              value: { input: { text: label } },
              silent,
            })),
          },
        ],
      },
    })
  );
  await expect.poll(() => buttons().length, FOCUS_WAIT).toBe(LABELS.length);
  return instance;
}

describe.each(HOSTS)('an answered option list on the %s host', (host) => {
  focusSetup();

  it.each([
    ['silent', true],
    ['sent', false],
  ])(
    'keeps only the chosen option in reach of Tab once a %s choice is answered',
    async (_kind, silent) => {
      const backend = fakeBackend({ autoResolve: true });
      const instance = await openWithOptions(host, silent, {
        messaging: {
          skipWelcome: true,
          customSendMessage: backend.customSendMessage,
        },
      });
      expect(states()).toEqual(
        LABELS.map((): OptionState => ({ pressed: null, unavailable: false }))
      );

      await userEvent.click(buttons()[1]);
      await expect.poll(() => states()[1].pressed, FOCUS_WAIT).toBe('true');
      expect(states()[1].unavailable).toBe(true);
      // A silent choice can still be changed until the assistant replies.
      expect(states()[0]).toEqual({ pressed: null, unavailable: !silent });
      expect(buttons()[0].disabled).toBe(!silent);

      await act(async () =>
        instance.messaging.addMessage({
          id: 'reply',
          output: {
            generic: [
              { response_type: MessageResponseTypes.TEXT, text: 'Noted' },
            ],
          },
        })
      );
      const answered = LABELS.map((_label, index) => ({
        pressed: index === 1 ? 'true' : null,
        unavailable: true,
      }));
      await expect.poll(states, FOCUS_WAIT).toEqual(answered);
      expect(backend.requests).toHaveLength(1);

      expect(buttons().map((button) => button.disabled)).toEqual([
        true,
        false,
        true,
      ]);
      buttons()[1].focus();
      expect(hasFocus(buttons()[1])).toBe(true);
      await userEvent.keyboard('{Enter} ');
      expect(states()).toEqual(answered);
      expect(backend.requests).toHaveLength(1);

      // Tab leaves the list from the chosen option in both directions, then
      // comes back to it.
      await userEvent.keyboard('{Tab}');
      expect(buttons().some(hasFocus)).toBe(false);
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
      expect(hasFocus(buttons()[1])).toBe(true);
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
      expect(buttons().some(hasFocus)).toBe(false);
    }
  );

  it('takes a list out of the Tab order when the user typed an answer instead', async () => {
    const instance = await openWithOptions(host, false);
    await act(async () => instance.messaging.send('Something else'));
    await expect
      .poll(() => buttons().every((button) => button.disabled), FOCUS_WAIT)
      .toBe(true);
    expect(states().map(({ pressed }) => pressed)).toEqual([null, null, null]);
  });
});
