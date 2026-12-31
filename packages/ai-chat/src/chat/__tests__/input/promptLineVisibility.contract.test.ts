/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { PageObjectID, type ChatUIConfig } from '../../../aiChatEntry';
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

// @covers config.promptLine config.promptLine.isOn
describe('promptLine.isOn', () => {
  contractSetup();

  it('shows the input when unset', async () => {
    await openChat();
    expect(inputShown()).toBe(true);
  });

  it('shows the input when true', async () => {
    await openChat({ promptLine: { isOn: true } });
    expect(inputShown()).toBe(true);
  });

  it('hides the input when false', async () => {
    await openChat({ promptLine: { isOn: false } });
    expect(inputShown()).toBe(false);
  });

  it('ignores the 1.x input key', async () => {
    const legacy = { input: { isVisible: false } };
    await openChat(legacy as Partial<ChatUIConfig>);
    expect(inputShown()).toBe(true);
  });
});
