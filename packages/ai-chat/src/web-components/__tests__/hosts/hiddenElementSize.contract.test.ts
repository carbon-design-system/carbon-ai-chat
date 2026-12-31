/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * With no `onViewChange`, a closed chat takes no room on the page: the element
 * goes to 0x0 over the host's own size, and back once the chat opens. The
 * class name alone, which `customElement.contract.test.ts` checks, hides
 * nothing if the element's own styles stop reading it.
 */

import { ViewType } from '../../../aiChatEntry.js';
import {
  ALIAS_TAG,
  changeView,
  contractElement,
  contractSetup,
} from '../../../chat/__tests__/helpers/contract/index.js';

/** The width and height the element's styles compute to, in pixels. */
function size(element: HTMLElement): number[] {
  const { inlineSize, blockSize } = getComputedStyle(element);
  return [parseFloat(inlineSize), parseFloat(blockSize)];
}

// @covers element.cds-aichat.onViewChange
describe.each(['cds-aichat', ALIAS_TAG] as const)(
  'the size of a closed %s',
  (tag) => {
    contractSetup();

    it('is 0x0 while the chat is closed, and the host’s size while it is open', async () => {
      const { instance, element } = await contractElement(tag, {
        properties: { messaging: { skipWelcome: true } },
        attributes: { style: 'inline-size: 400px; block-size: 500px' },
      });
      expect(size(element)).toEqual([0, 0]);
      await changeView(instance, ViewType.MAIN_WINDOW);
      expect(size(element)).toEqual([400, 500]);
      await changeView(instance, { mainWindow: false });
      expect(size(element)).toEqual([0, 0]);
    });
  }
);
