/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The space above the error the chat shows in place of a reply it can't draw,
 * measured in a real browser. Such a reply has no byline, so the error itself
 * keeps the space from the message above.
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import { MessageResponseTypes, type GenericItem } from '../../../aiChatEntry';
import { contractSetup, flatParent } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

const REQUEST = 'A request above the error';
const ERROR = 'This reply could not be shown';
const GAP = 16;
// The chat scrolls and settles its layout after it adds a message.
const LAYOUT_WAIT = { timeout: 5000 };

/** The box of the nearest element around `text` that matches `selector`. */
function boxAround(text: string, selector: string): DOMRect {
  let node: Node = page.getByText(text, { exact: true }).element();
  while (!(node instanceof Element && node.matches(selector))) {
    node = flatParent(node);
  }
  return node.getBoundingClientRect();
}

afterEach(async () => {
  await resetInputHostPage();
});

describe.each(INPUT_HOSTS)('%s reply that cannot be drawn', (host) => {
  contractSetup();

  it('shows its error 16px below the request', async () => {
    const { instance } = await mountInputHost(host, {
      strings: { errors_singleMessage: ERROR },
    });
    await act(() => instance.send(REQUEST));
    // An option reply whose options are missing, as a faulty backend sends it.
    await act(() =>
      instance.messaging.addMessage({
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.OPTION,
              options: null,
            } as unknown as GenericItem,
          ],
        },
      })
    );
    await expect.element(page.getByText(ERROR, { exact: true })).toBeVisible();
    await expect
      .poll(
        () =>
          boxAround(ERROR, 'cds-aichat-inline-error').top -
          boxAround(REQUEST, '.cds-aichat--sent--bubble').bottom,
        LAYOUT_WAIT
      )
      .toBeCloseTo(GAP, 0);
  });
});
