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
 * mirror in a right-to-left page.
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
