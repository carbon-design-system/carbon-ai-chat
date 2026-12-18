/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { CancellationReason } from '../../../aiChatEntry.js';
import {
  byRole,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  finishSend,
  instanceSender,
  pause,
  startSend,
} from '../helpers/contract/index.js';

const strings = {
  input_stopResponse: 'Stop contract response',
};

async function openChat() {
  const backend = fakeBackend();
  const mount = await contractChat({
    openChatByDefault: true,
    strings,
    messaging: {
      skipWelcome: true,
      showStopButtonImmediately: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  return { ...mount, backend, sender: instanceSender(mount.instance, backend) };
}

// @covers instance.send config.messaging.customSendMessage
// @covers config.messaging.showStopButtonImmediately event.stopStreaming

describe('Stop before a reply starts, with a request queued', () => {
  contractSetup();

  it('keeps the next request in the queue slot, so a third send waits and Stop reaches it', async () => {
    const { backend, sender } = await openChat();

    // A is in flight with no reply yet. B waits behind it.
    const first = await startSend(sender, 'first');
    let secondDone: Promise<void>;
    await act(async () => {
      secondDone = sender.send('second');
    });
    expect(backend.texts()).toEqual(['first']);

    // Stop ends A. B goes out next.
    await click(byRole('button', strings.input_stopResponse));
    await act(() => first.done);
    expect(first.sent.options.signal.reason).toBe(
      CancellationReason.STOP_STREAMING
    );
    const second = await backend.next();
    expect(second.request.input.text).toBe('second');

    // B is still in flight, so C must wait for it.
    let thirdDone: Promise<void>;
    await act(async () => {
      thirdDone = sender.send('third');
    });
    await pause();
    expect(backend.texts()).toEqual(['first', 'second']);

    // Stop must reach B.
    await click(byRole('button', strings.input_stopResponse));
    await act(() => secondDone);
    expect(second.options.signal.aborted).toBe(true);

    // C goes out once B has ended.
    const third = await backend.next();
    expect(third.request.input.text).toBe('third');
    await finishSend({ sent: third, done: thirdDone });
    expect(backend.texts()).toEqual(['first', 'second', 'third']);
  });
});
