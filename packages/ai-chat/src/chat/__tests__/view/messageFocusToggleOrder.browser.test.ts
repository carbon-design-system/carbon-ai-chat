/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The `messageFocusToggle` shortcut on keys that a control in the message list
 * also handles. The order of the real key events decides which one acts, so
 * these run in a browser.
 */

import { act } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';

import {
  MessageResponseTypes,
  PageObjectId,
  ViewType,
} from '../../../aiChatEntry';
import type { ChatShortcutConfig } from '../../../types/config/ShortcutConfig';
import { contractSetup, deepActiveElement } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

afterEach(resetInputHostPage);

describe.each(INPUT_HOSTS)('%s messageFocusToggle order', (host) => {
  contractSetup();

  const SLOT_NAME = 'reply-footer';

  /** Mounts a chat with one reply, and turns the shortcut on for `shortcut`. */
  async function mount(shortcut: ChatShortcutConfig) {
    const chat = await mountInputHost(host, {
      keyboardShortcuts: { messageFocusToggle: { isOn: true, ...shortcut } },
    });
    await act(() =>
      chat.instance.messaging.addMessage({
        id: 'reply',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text: 'A reply',
              message_item_options: {
                custom_footer_slot: { is_on: true, slot_name: SLOT_NAME },
              },
            },
          ],
        },
      })
    );
    await expect.element(page.getByText('A reply').first()).toBeVisible();
    return chat;
  }

  const input = () =>
    page.getByTestId(PageObjectId.INPUT).element() as HTMLElement;
  const inputHasFocus = () => deepActiveElement() === input();

  it('returns to the input from a reply', async () => {
    await mount({ key: 'Escape' });
    await act(async () => input().focus());
    await expect.poll(inputHasFocus).toBe(true);

    await userEvent.keyboard('{Escape}');
    await expect.poll(inputHasFocus).toBe(false);

    await userEvent.keyboard('{Escape}');
    await expect.poll(inputHasFocus).toBe(true);
  });

  it.each([
    ['start', 0, 'Enter', '{Enter}'],
    ['end', 1, 'Enter', '{Enter}'],
    ['end', 1, ' ', '{ }'],
  ])(
    'returns to the input from the %s of the chat history (handle %i, key "%s")',
    async (_name, index, key, press) => {
      const { root } = await mount({ key, modifiers: { ctrl: true } });
      const handles = root.querySelectorAll<HTMLElement>(
        '.cds-aichat--messages--scroll-handle-desktop'
      );
      await act(async () => handles[index].focus());

      await userEvent.keyboard(`{Control>}${press}{/Control}`);
      await expect.poll(inputHasFocus).toBe(true);
    }
  );

  it('still works after the chat closes and opens again', async () => {
    const { instance } = await mount({ key: 'Escape' });
    await act(() => instance.changeView(ViewType.LAUNCHER));
    await act(() => instance.changeView(ViewType.MAIN_WINDOW));
    await act(async () => input().focus());

    await userEvent.keyboard('{Escape}');
    await expect.poll(inputHasFocus).toBe(false);
    await userEvent.keyboard('{Escape}');
    await expect.poll(inputHasFocus).toBe(true);
  });

  it('returns to the input with Escape while the shortcut is off', async () => {
    const { root } = await mount({ isOn: false });
    const handles = root.querySelectorAll<HTMLElement>(
      '.cds-aichat--message--focus-handle'
    );
    await act(async () => handles[handles.length - 1].focus());
    expect(inputHasFocus()).toBe(false);

    await userEvent.keyboard('{Escape}');
    await expect.poll(inputHasFocus).toBe(true);
  });

  it('leaves a key that content in a reply handles and stops', async () => {
    const { slotHost } = await mount({ key: 'Escape' });
    const button = document.createElement('button');
    button.slot = SLOT_NAME;
    button.textContent = 'Host button';
    const onKeyDown = vi.fn((event: KeyboardEvent) => event.stopPropagation());
    button.addEventListener('keydown', onKeyDown);
    slotHost.append(button);
    await act(async () => button.focus());

    await userEvent.keyboard('{Escape}');
    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(deepActiveElement()).toBe(button);
  });
});
