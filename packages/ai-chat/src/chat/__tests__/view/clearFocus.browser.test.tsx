/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import {
  ChatInstance,
  MessageResponseTypes,
  PageObjectId,
  PanelType,
} from '../../../aiChatEntry';
import { byTestId, focusHostButton, pause } from '../helpers/contract';
import { deepAll } from '../helpers/browserPanels';
import { settle } from '../helpers/browserScroll';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  isVisible,
  openChat,
} from '../helpers/browserFocus';

/**
 * Where focus goes when an app clears the conversation, on both hosts. An app
 * clears it to show another chat, often from its own chat list, so focus stays
 * where the user is.
 */

const LINK_URL = 'https://www.ibm.com/clear-focus';
const USER_DEFINED_BUTTON = 'clear-focus-user-defined';

focusSetup();

const input = () => byTestId(PageObjectId.INPUT);

/** What an app does to switch chats. */
async function switchChat(instance: ChatInstance) {
  await act(async () => {
    await instance.messaging.clearConversation();
    await instance.messaging.insertHistory([
      {
        message: {
          id: 'from-history',
          output: {
            generic: [
              { response_type: MessageResponseTypes.TEXT, text: 'Earlier' },
            ],
          },
        },
        time: new Date(0).toISOString(),
      },
    ]);
  });
}

/** Long enough for a late focus request to land. */
const waitForLateFocus = () => pause(300);

it('moves to the input when a clear closes the workspace with focus in it', async () => {
  await page.viewport(1400, 800);
  const instance = await openChat('web-component', 'ltr');
  document.querySelector<HTMLElement>('cds-aichat-custom-element').style.width =
    '1300px';
  const startOver = document.createElement('button');
  startOver.textContent = 'Start over';
  startOver.addEventListener('click', () => {
    void instance.messaging.clearConversation();
  });
  instance.writeableElements.workspacePanelElement.append(startOver);
  await act(async () => {
    instance.customPanels
      .getPanel(PanelType.WORKSPACE)
      .open({ title: 'Workspace' });
  });
  await expect.poll(() => isVisible(startOver), FOCUS_WAIT).toBe(true);
  startOver.focus();
  expect(hasFocus(startOver)).toBe(true);
  await act(async () => startOver.click());
  await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
});

for (const host of HOSTS) {
  describe(`clearConversation focus (${host})`, () => {
    it('stays on a control outside the chat', async () => {
      const instance = await openChat(host, 'ltr');
      const button = focusHostButton();
      await switchChat(instance);
      await waitForLateFocus();
      expect(hasFocus(button)).toBe(true);
    });

    it('stays in the message input', async () => {
      const instance = await openChat(host, 'ltr');
      await switchChat(instance);
      await waitForLateFocus();
      expect(hasFocus(input())).toBe(true);
    });

    it('stays on the page when nothing has focus', async () => {
      const instance = await openChat(host, 'ltr');
      focusHostButton().blur();
      await switchChat(instance);
      await waitForLateFocus();
      expect(document.activeElement).toBe(document.body);
    });

    it('stays on the page when a focused message link was blurred before', async () => {
      const instance = await openChat(host, 'ltr');
      const text = `Read [the guide](${LINK_URL}).`;
      await act(() =>
        instance.messaging.addMessage({
          output: {
            generic: [{ response_type: MessageResponseTypes.TEXT, text }],
          },
        })
      );
      const link = () => deepAll<HTMLElement>(`a[href="${LINK_URL}"]`)[0];
      await expect.poll(link, FOCUS_WAIT).toBeDefined();
      link().focus();
      link().blur();
      await switchChat(instance);
      await waitForLateFocus();
      expect(document.activeElement).toBe(document.body);
    });

    it.each([
      [
        'a link in a message',
        {
          response_type: MessageResponseTypes.TEXT as const,
          text: `Read [the guide](${LINK_URL}).`,
        },
        `a[href="${LINK_URL}"]`,
      ],
      [
        'a control the app renders in a message',
        { response_type: MessageResponseTypes.USER_DEFINED as const },
        `#${USER_DEFINED_BUTTON}`,
      ],
    ])('moves to the input when it removes %s', async (_name, item, target) => {
      const instance = await openChat(host, 'ltr', {
        renderUserDefinedResponse: () => {
          if (host === 'react') {
            return (
              <button type="button" id={USER_DEFINED_BUTTON}>
                Open
              </button>
            );
          }
          const button = document.createElement('button');
          button.id = USER_DEFINED_BUTTON;
          button.textContent = 'Open';
          return button;
        },
      });
      await act(() =>
        instance.messaging.addMessage({ output: { generic: [item] } })
      );
      const control = () => deepAll<HTMLElement>(target)[0] ?? null;
      await expect.poll(control, FOCUS_WAIT).not.toBeNull();
      control().focus();
      expect(hasFocus(control())).toBe(true);

      await switchChat(instance);
      await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
    });

    describe('with focus on the scroll-to-bottom button', () => {
      const button = () =>
        deepAll<HTMLElement>('.cds-aichat__scroll-to-bottom-button')[0] ?? null;

      async function focusButton() {
        const instance = await openChat(host, 'ltr');
        const text = Array(80).fill('A line of a long reply.').join('\n\n');
        await act(() =>
          instance.messaging.addMessage({
            output: {
              generic: [{ response_type: MessageResponseTypes.TEXT, text }],
            },
          })
        );
        const list = deepAll<HTMLElement>('.cds-aichat--messages__wrapper')[0];
        await settle(() => [list.scrollTop, list.scrollHeight]);
        act(() => instance.doAutoScroll({ scrollToTop: 0 }));
        await expect.poll(button, FOCUS_WAIT).not.toBeNull();
        button().focus();
        expect(hasFocus(button())).toBe(true);
        return instance;
      }

      it('moves to the input once the button goes', async () => {
        await switchChat(await focusButton());
        await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
        expect(button()).toBeNull();
      });

      it('stays where the user moves it before the button goes', async () => {
        await switchChat(await focusButton());
        const outside = focusHostButton();
        await expect.poll(button, FOCUS_WAIT).toBeNull();
        await waitForLateFocus();
        expect(hasFocus(outside)).toBe(true);
      });
    });

    it('moves to the input when it removes the stop button', async () => {
      const instance = await openChat(host, 'ltr', {
        messaging: {
          skipWelcome: true,
          showStopButtonImmediately: true,
          customSendMessage: () => new Promise<void>(() => {}),
        },
      });
      act(() => {
        void instance.send('Hello');
      });
      const button = () =>
        deepAll<HTMLElement>('cds-icon-button, button').find((element) =>
          /stop/i.test(
            `${element.className} ${element.textContent} ${element.ariaLabel}`
          )
        ) ?? null;
      await expect.poll(button, FOCUS_WAIT).not.toBeNull();
      button().focus();
      expect(hasFocus(button())).toBe(true);

      await switchChat(instance);
      await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
    });

    it('still moves to the input when the conversation restarts', async () => {
      const instance = await openChat(host, 'ltr');
      focusHostButton();
      await act(() => instance.messaging.restartConversation());
      await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
    });
  });
}
