/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { CancellationReason, type PublicConfig } from '../../../aiChatEntry';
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
} from '../helpers/contract';

const strings = {
  input_stopResponse: 'Stop contract response',
};

async function openChat(onError?: PublicConfig['onError']) {
  const backend = fakeBackend();
  const mount = await contractChat({
    openChatByDefault: true,
    strings,
    onError,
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

// @covers instance.messaging.failTurn config.onError state.status
describe('a transport that rejects on its own abort signal', () => {
  contractSetup();

  it.each(['Stop', 'failTurn'] as const)(
    'adds no error after %s ends the turn, and the queued send still runs',
    async (end) => {
      const onError = vi.fn();
      const { instance, backend, sender } = await openChat(onError);
      const first = await startSend(sender, 'first');
      const outcome = first.done.then(
        () => 'sent',
        (error: Error) => error.message
      );
      // What `fetch` does with the chat's signal.
      first.sent.options.signal.addEventListener('abort', () =>
        first.sent.reject(new Error('Transport closed on abort'))
      );
      let secondDone: Promise<void>;
      await act(async () => {
        secondDone = sender.send('second');
      });

      if (end === 'Stop') {
        await click(byRole('button', strings.input_stopResponse));
      } else {
        await act(() =>
          instance.messaging.failTurn({
            messageID: first.sent.request.id,
            error: { message: 'Failed by the host' },
          })
        );
      }

      const second = await backend.next();
      expect(second.request.input.text).toBe('second');
      expect(await outcome).toBe(
        end === 'Stop' ? 'sent' : 'Failed by the host'
      );
      expect(instance.state.get().status).toBe('submitted');
      expect(instance.state.get().error).toBeNull();
      await finishSend({ sent: second, done: secondDone });
      expect(instance.state.get().status).toBe('ready');
      expect(onError).not.toHaveBeenCalled();
    }
  );
});
