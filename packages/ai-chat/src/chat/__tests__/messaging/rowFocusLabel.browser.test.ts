/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The label a screen reader speaks for the message that has focus. The chat
 * builds it when an arrow key moves focus, and hides the message's content
 * while the message has focus, so only a real browser's focus shows both.
 */

import { act } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import type { ChatInstance } from '../../../aiChatEntry';
import {
  accessibleName,
  addChunk,
  byRole,
  contractSetup,
  deepActiveElement,
  mainPanelText,
  partialText,
  textResponse,
} from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';
import { deepAll } from '../helpers/browserPanels';

// Set through `strings`, so the test owns the words. The first two name the
// buttons that move focus into the message list.
const FIRST_MESSAGE = 'Go to the first message';
const LAST_MESSAGE = 'Go to the last message';
const SPEAKER = 'Reply:';

const FIRST_REPLY = 'The first reply';
const LAST_REPLY = 'The last reply';

function focusedName(): string {
  return accessibleName(deepActiveElement());
}

/** The text of each polite live region, where the chat writes announcements. */
function announcements(): string[] {
  return deepAll('[aria-live="polite"]').map((region) =>
    region.textContent.trim()
  );
}

/** Presses the named button from the keyboard, as a user does to reach a message. */
async function focusMessage(button: string, text: string) {
  await expect.poll(mainPanelText).toContain(text);
  byRole('button', button).focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(focusedName).toBe(`${SPEAKER} ${text}`);
}

afterEach(async () => {
  await resetInputHostPage();
});

describe.each(INPUT_HOSTS)('%s focused message', (host) => {
  contractSetup();

  let instance: ChatInstance;

  beforeEach(async () => {
    ({ instance } = await mountInputHost(host, {
      strings: {
        messages_scrollHandleDetailedNoShortcut: FIRST_MESSAGE,
        messages_scrollHandleEndDetailedNoShortcut: LAST_MESSAGE,
        messages_assistantSaid: SPEAKER,
      },
    }));
    await act(() => instance.messaging.addMessage(textResponse(FIRST_REPLY)));
    await act(() => instance.messaging.addMessage(textResponse(LAST_REPLY)));
  });

  it.each([
    ['last', LAST_MESSAGE, LAST_REPLY, 'ArrowDown'],
    ['first', FIRST_MESSAGE, FIRST_REPLY, 'ArrowUp'],
  ])(
    'keeps its text in the label when the %s message gets an arrow key past the end',
    async (_position, button, text, key) => {
      await focusMessage(button, text);
      const row = deepActiveElement();
      await userEvent.keyboard(`{${key}}`);
      expect(deepActiveElement()).toBe(row);
      expect(focusedName()).toBe(`${SPEAKER} ${text}`);
    }
  );

  it.each([
    ['Enter', '{Enter}'],
    ['Space', ' '],
  ])('announces its text on %s at the end of the list', async (_name, key) => {
    // Both replies are announced as they arrive. Let that finish first.
    await expect.poll(() => announcements().join()).toContain(LAST_REPLY);
    await focusMessage(FIRST_MESSAGE, FIRST_REPLY);
    await userEvent.keyboard('{ArrowUp}');
    const announcement = `${SPEAKER} ${FIRST_REPLY}`;
    expect(announcements()).not.toContain(announcement);
    await userEvent.keyboard(key);
    await expect.poll(announcements).toContain(announcement);
  });

  it('adds text that streamed in to the label at the next arrow key', async () => {
    await addChunk(instance, partialText('streamed', 'item', 'Half'));
    await focusMessage(LAST_MESSAGE, 'Half');
    await addChunk(instance, partialText('streamed', 'item', ' and the rest'));
    await expect.poll(mainPanelText).toContain('Half and the rest');
    await userEvent.keyboard('{ArrowDown}');
    expect(focusedName()).toBe(`${SPEAKER} Half and the rest`);
  });
});
