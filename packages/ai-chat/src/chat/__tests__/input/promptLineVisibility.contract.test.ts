/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { PageObjectID } from '../../../aiChatEntry';
import {
  byTestId,
  contractSetup,
  isHidden,
  openChat,
} from '../helpers/contract';

/** Whether the built-in input field is on the page and not hidden. */
function inputShown(): boolean {
  const field = byTestId(PageObjectID.INPUT);
  return field !== null && !isHidden(field);
}

// @covers config.input config.input.isVisible
describe('input.isVisible', () => {
  contractSetup();

  it('shows the input when unset', async () => {
    await openChat();
    expect(inputShown()).toBe(true);
  });

  it('shows the input when true', async () => {
    await openChat({ input: { isVisible: true } });
    expect(inputShown()).toBe(true);
  });

  it('hides the input when false', async () => {
    await openChat({ input: { isVisible: false } });
    expect(inputShown()).toBe(false);
  });
});
