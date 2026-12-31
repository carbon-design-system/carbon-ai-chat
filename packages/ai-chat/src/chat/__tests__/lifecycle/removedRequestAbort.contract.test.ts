/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { CancellationReason, type LifecycleConfig } from '../../../aiChatEntry';
import {
  contractChat,
  contractSetup,
  fakeBackend,
  finishSend,
  instanceSender,
  removePastWindow,
  startSend,
  textResponse,
} from '../helpers/contract';

/** Mounts a chat and starts a send that the backend leaves open. */
async function sendInFlight(namespace: string, lifecycle: LifecycleConfig) {
  const backend = fakeBackend();
  const { instance, unmount } = await contractChat({
    namespace,
    lifecycle,
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  const started = await startSend(instanceSender(instance, backend), 'hello');
  return { instance, signal: started.sent.options.signal, started, unmount };
}

// @covers config.messaging.customSendMessage config.lifecycle.releaseGraceMs
// @covers config.lifecycle.onUnmount export.aiChatEntry.CancellationReason
describe('the signal of a request in flight when the chat is removed', () => {
  contractSetup();

  it('stays open through the grace window, and its reply lands in the chat the next mount shows', async () => {
    const namespace = 'request-through-remount';
    const { signal, started, unmount } = await sendInFlight(namespace, {});
    await act(async () => unmount());
    expect(signal.aborted).toBe(false);

    const next = await contractChat({
      namespace,
      messaging: { skipWelcome: true },
    });
    await act(() =>
      started.sent.instance.messaging.addMessage(
        textResponse('Late reply', 'late')
      )
    );
    await finishSend(started);
    expect(signal.aborted).toBe(false);
    expect(next.instance.state.get().messages.map(({ id }) => id)).toContain(
      'late'
    );
  });

  it('aborts with CHAT_REMOVED once the grace window runs out', async () => {
    const { signal, unmount } = await sendInFlight('abort-past-window', {
      releaseGraceMs: 0,
    });
    await removePastWindow(unmount);
    expect(signal.aborted).toBe(true);
    expect(signal.reason).toBe(CancellationReason.CHAT_REMOVED);
  });

  it('aborts with CHAT_REMOVED when removal destroys the chat', async () => {
    const { signal, unmount } = await sendInFlight('abort-on-destroy', {
      onUnmount: 'destroy',
    });
    await act(async () => unmount());
    await waitFor(() => expect(signal.aborted).toBe(true));
    expect(signal.reason).toBe(CancellationReason.CHAT_REMOVED);
  });
});

// @covers instance.getState
describe('getState on the instance of a chat that shut down', () => {
  contractSetup();

  it('keeps returning the last state, with no console error', async () => {
    const { instance, unmount } = await contractChat({
      namespace: 'last-state',
      lifecycle: { releaseGraceMs: 0 },
      messaging: { skipWelcome: true },
    });
    const { viewState } = instance.getState();
    await removePastWindow(unmount);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    logged.mockClear();

    expect(viewState).toBeDefined();
    expect(instance.getState().viewState).toEqual(viewState);
    expect(logged).not.toHaveBeenCalled();
  });
});
