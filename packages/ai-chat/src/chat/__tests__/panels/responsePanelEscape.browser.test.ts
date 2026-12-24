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
  ButtonItemType,
  type ChatInstance,
  MessageResponseTypes,
} from '../../../aiChatEntry';
import { allByRole, byRole } from '../helpers/contract';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  isVisible,
  openChat,
} from '../helpers/browserFocus';
import { deep, deepAll } from '../helpers/browserPanels';

/**
 * The way out of a panel that a message opens without a header. It has no back
 * button and the chat behind it is inert, so Escape must close it.
 */

const OPENER = 'Open the panel';
const TITLE = 'Panel from a message';
const PLAIN_TEXT = 'Nothing here takes focus.';
const CODE_TEXT = '```js\nconst answer = 42;\n```';

focusSetup();

const shownDialog = (name: string) =>
  allByRole('dialog', name).find(isVisible) ?? null;

const panelNamed = (name: 'custom' | 'response') =>
  deep<HTMLElement & { open: boolean }>(
    `cds-aichat-panel[data-panel-name="${name}"]`
  );
const responsePanel = () => panelNamed('response');
const focusIsIn = (panel: HTMLElement) => panel.matches(':focus-within');

/** Opens the panel from its message with the keyboard, and returns its opener. */
async function openFromMessage(
  instance: ChatInstance,
  text: string
): Promise<HTMLElement> {
  await act(() =>
    instance.messaging.addMessage({
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.BUTTON,
            button_type: ButtonItemType.SHOW_PANEL,
            label: OPENER,
            panel: {
              title: TITLE,
              show_header: false,
              body: [{ response_type: MessageResponseTypes.TEXT, text }],
            },
          },
        ],
      },
    } as never)
  );
  await expect
    .poll(() => allByRole('button', OPENER).length, FOCUS_WAIT)
    .toBe(1);
  const opener = byRole('button', OPENER);
  opener.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => shownDialog(TITLE), FOCUS_WAIT).not.toBeNull();
  await expect.poll(() => focusIsIn(responsePanel()), FOCUS_WAIT).toBe(true);
  return opener;
}

for (const framework of HOSTS) {
  it(`${framework}: Escape closes a header-free response panel with nothing focusable and returns focus to its opener`, async () => {
    const instance = await openChat(framework, 'ltr');
    const opener = await openFromMessage(instance, PLAIN_TEXT);
    // A page around the chat, such as a modal, must not close on this Escape.
    const pageEscapes: KeyboardEvent[] = [];
    const recordEscape = (event: KeyboardEvent) => pageEscapes.push(event);
    document.addEventListener('keydown', recordEscape);
    try {
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => shownDialog(TITLE), FOCUS_WAIT).toBeNull();
      await expect.poll(() => hasFocus(opener), FOCUS_WAIT).toBe(true);
      expect(pageEscapes).toHaveLength(0);
    } finally {
      document.removeEventListener('keydown', recordEscape);
    }
  });
}

it('gives an open tooltip in the panel the first Escape, and the panel the next one', async () => {
  const instance = await openChat('react', 'ltr');
  // Focus lands on the code block's copy button, which opens its tooltip.
  const opener = await openFromMessage(instance, CODE_TEXT);
  const tooltipShows = () =>
    deepAll<HTMLElement & { open: boolean }>('cds-tooltip').some(
      (tooltip) => tooltip.open
    );
  await expect.poll(tooltipShows, FOCUS_WAIT).toBe(true);
  await userEvent.keyboard('{Escape}');
  await expect.poll(tooltipShows, FOCUS_WAIT).toBe(false);
  expect(responsePanel().open).toBe(true);

  await userEvent.keyboard('{Escape}');
  await expect.poll(() => shownDialog(TITLE), FOCUS_WAIT).toBeNull();
  await expect.poll(() => hasFocus(opener), FOCUS_WAIT).toBe(true);
});

it('closes only the custom panel covering a header-free response panel, then the response panel', async () => {
  const instance = await openChat('react', 'ltr');
  const opener = await openFromMessage(instance, PLAIN_TEXT);
  await act(() =>
    instance.customPanels
      .getPanel()
      .open({ title: 'Cover', hidePanelHeader: true, disableAnimation: true })
  );
  await expect.poll(() => shownDialog('Cover'), FOCUS_WAIT).not.toBeNull();
  await expect
    .poll(() => focusIsIn(panelNamed('custom')), FOCUS_WAIT)
    .toBe(true);
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => shownDialog('Cover'), FOCUS_WAIT).toBeNull();
  await expect.poll(() => focusIsIn(responsePanel()), FOCUS_WAIT).toBe(true);
  expect(responsePanel().open).toBe(true);

  await userEvent.keyboard('{Escape}');
  await expect.poll(() => shownDialog(TITLE), FOCUS_WAIT).toBeNull();
  await expect.poll(() => hasFocus(opener), FOCUS_WAIT).toBe(true);
});
