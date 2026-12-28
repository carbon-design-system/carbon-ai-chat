/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Whether a long word below a reply wraps inside the chat, measured in a real
 * browser. The footer inherits its wrapping, and the chat clips what doesn't
 * fit, so only a real layout shows it.
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import {
  MessageResponseTypes,
  PageObjectId,
  type GenericItem,
} from '../../../aiChatEntry';
import { contractSetup } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

const SLOT_NAME = 'reply-footer';
/** One word, about three times as wide as the message column. */
const longWord = (label: string) => `${label}${'x'.repeat(300)}`;
const FOOTER = longWord('footer');
// Media the browser can load without a network.
const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';
const AUDIO = 'data:audio/wav;base64,UklGRiQAAABXQVZF';

/** A reply of each kind whose own text wraps. */
const REPLIES: [string, GenericItem][] = [
  ['a text reply', { response_type: MessageResponseTypes.TEXT, text: 'Hi' }],
  [
    'an option reply',
    {
      response_type: MessageResponseTypes.OPTION,
      title: 'Pick one',
      options: [{ label: 'One', value: { input: { text: 'One' } } }],
    },
  ],
  [
    'an inline error',
    { response_type: MessageResponseTypes.INLINE_ERROR, text: 'It failed' },
  ],
  [
    'an image reply',
    { response_type: MessageResponseTypes.IMAGE, source: IMAGE },
  ],
  [
    'an audio reply',
    { response_type: MessageResponseTypes.AUDIO, source: AUDIO },
  ],
];

/**
 * The element that shows `text`. The feedback text is in the page once per
 * rating, and the positive panel, which the test opens, comes first.
 */
const showing = (text: string) => page.getByText(text).first();

/** How far `text` runs past either edge of the chat, in pixels. */
function cutOff(text: string): number {
  const range = document.createRange();
  range.selectNodeContents(showing(text).element());
  const box = range.getBoundingClientRect();
  const chat = page
    .getByTestId(PageObjectId.MAIN_PANEL)
    .element()
    .getBoundingClientRect();
  return Math.max(0, chat.left - box.left, box.right - chat.right);
}

afterEach(resetInputHostPage);

describe.each(INPUT_HOSTS)('%s reply footer', (host) => {
  contractSetup();

  async function addReply(item: GenericItem) {
    const { instance, slotHost } = await mountInputHost(host);
    await act(() =>
      instance.messaging.addMessage({
        id: 'reply',
        output: { generic: [item] },
      })
    );
    return slotHost;
  }

  it.each(REPLIES)(
    'wraps a long word in the custom footer of %s',
    async (_name, item) => {
      const slotHost = await addReply({
        ...item,
        message_item_options: {
          custom_footer_slot: { is_on: true, slot_name: SLOT_NAME },
        },
      });
      const footer = document.createElement('div');
      footer.slot = SLOT_NAME;
      footer.textContent = FOOTER;
      slotHost.append(footer);

      await expect.element(showing(FOOTER)).toBeVisible();
      await expect.poll(() => cutOff(FOOTER)).toBe(0);
    }
  );

  it('wraps a long word in the feedback panel', async () => {
    const [title, prompt, disclaimer] = ['title', 'prompt', 'terms'].map(
      longWord
    );
    await addReply({
      response_type: MessageResponseTypes.TEXT,
      text: 'Hi',
      message_item_options: {
        feedback: { is_on: true, id: 'feedback', title, prompt, disclaimer },
      },
    });
    // The button's host and its inner button share the name.
    await page
      .getByRole('button', { name: 'I like this response' })
      .first()
      .click();

    await expect.element(showing(title)).toBeVisible();
    for (const text of [title, prompt, disclaimer]) {
      await expect.poll(() => cutOff(text), { message: text }).toBe(0);
    }
  });
});
