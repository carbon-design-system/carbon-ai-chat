/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * How wide an image reply is next to a text reply, measured in a real browser.
 * The width comes from the chat's styles and the row element's layout together.
 */

import { act } from '@testing-library/react';

import { MessageResponseTypes } from '../../../aiChatEntry';
import { contractSetup } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

// A 1x1 image the browser can load without a network.
const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';

afterEach(resetInputHostPage);

describe.each(INPUT_HOSTS)('%s image reply', (host) => {
  contractSetup();

  it('is as wide as a text reply', async () => {
    const { instance, root } = await mountInputHost(host);
    await act(() =>
      instance.messaging.addMessage({
        id: 'reply',
        output: {
          generic: [
            { response_type: MessageResponseTypes.TEXT, text: 'Hi' },
            { response_type: MessageResponseTypes.IMAGE, source: IMAGE },
          ],
        },
      })
    );
    const width = (selector: string) =>
      root.querySelector(selector)?.getBoundingClientRect().width;

    await expect
      .poll(() => width('.cds-aichat--received--text'))
      .toBeGreaterThan(0);
    await expect
      .poll(() => width('.cds-aichat--received--width-reduced'))
      .toBe(width('.cds-aichat--received--text'));
  });
});
