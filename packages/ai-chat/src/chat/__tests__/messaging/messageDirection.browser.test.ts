/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import {
  ButtonItemType,
  type GenericItem,
  MessageResponseTypes,
} from '../../../aiChatEntry';
import {
  DIRECTIONS,
  FOCUS_WAIT,
  focusSetup,
  isVisible,
  openChat,
} from '../helpers/browserFocus';
import { deep } from '../helpers/browserPanels';

/**
 * How messages lay out in each page direction. Icons that point somewhere
 * mirror in a right-to-left page, and text starts at the reading edge.
 */

const IMAGE =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/%3E';

focusSetup();

async function openWith(
  direction: (typeof DIRECTIONS)[number],
  item: GenericItem
) {
  const instance = await openChat('react', direction);
  await act(() =>
    instance.messaging.addMessage({ output: { generic: [item] } } as never)
  );
}

/** The sides of the box the element's text fills, not of the element. */
function textBox(element: Element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect();
}

const IMAGE_BUTTONS: { name: string; item: Record<string, unknown> }[] = [
  {
    name: 'a panel image button',
    item: { button_type: ButtonItemType.SHOW_PANEL, panel: { body: [] } },
  },
  {
    name: 'a linked image',
    item: { button_type: ButtonItemType.URL, url: 'https://example.com/docs' },
  },
];

for (const { name, item } of IMAGE_BUTTONS) {
  it.each([
    { direction: 'ltr', transform: 'none' },
    { direction: 'rtl', transform: 'matrix(-1, 0, 0, 1, 0, 0)' },
  ] as const)(
    `draws the icon of ${name} with transform $transform in $direction`,
    async ({ direction, transform }) => {
      await openWith(direction, {
        response_type: MessageResponseTypes.BUTTON,
        label: 'Docs',
        image_url: IMAGE,
        ...item,
      } as GenericItem);
      const icon = () => deep('.cds-aichat--image__icon');
      await expect.poll(() => isVisible(icon()), FOCUS_WAIT).toBe(true);
      expect(getComputedStyle(icon()).transform).toBe(transform);
    }
  );
}

const SHORT = 'Pick one';
const LONG = 'The delivery options for your order this week';

for (const part of ['title', 'description'] as const) {
  it.each([
    { direction: 'ltr', edge: 'left' },
    { direction: 'rtl', edge: 'right' },
  ] as const)(
    `starts an option ${part} at the $edge edge in $direction`,
    async ({ direction, edge }) => {
      // The block is as wide as its longer line, so the short one shows where
      // text starts.
      await openWith(direction, {
        response_type: MessageResponseTypes.OPTION,
        title: part === 'title' ? SHORT : LONG,
        description: part === 'description' ? SHORT : LONG,
        options: [{ label: 'Red', value: { input: { text: 'red' } } }],
      } as GenericItem);
      const block = () => deep(`.cds-aichat--text-block__${part}`);
      const line = () => deep('p', block());
      await expect.poll(() => isVisible(line()), FOCUS_WAIT).toBe(true);
      const text = textBox(line());
      const box = block().getBoundingClientRect();
      expect(box.width - text.width).toBeGreaterThan(50);
      expect(Math.abs(text[edge] - box[edge])).toBeLessThan(2);
    }
  );
}
