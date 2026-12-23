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
  ChatInstance,
  MessageErrorState,
  OnErrorType,
} from '../../../aiChatEntry.js';
import {
  SEND_ERROR_MESSAGE,
  contractChat,
  contractSetup,
} from '../helpers/contract/index.js';

/** A closed chat whose first send fails, and whose later sends succeed. */
async function failingFirstSend() {
  const onError = vi.fn();
  const requestIDs: string[] = [];
  let calls = 0;
  const { instance } = await contractChat({
    onError,
    messaging: {
      skipWelcome: true,
      customSendMessage: async (request) => {
        requestIDs.push(request.id);
        calls += 1;
        if (calls === 1) {
          throw new Error('down');
        }
      },
    },
  });
  return { instance, onError, requestIDs };
}

/** Sends `text` through `messaging.send` and swallows a rejection. */
async function sendIgnoringFailure(
  instance: ChatInstance,
  text: string
): Promise<void> {
  await act(async () => {
    await instance.messaging.send(text).catch((): void => undefined);
  });
}

// @covers state.error state.status config.onError export.aiChatEntry.OnErrorType
describe('state.error', () => {
  contractSetup();

  it('starts null', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    expect(instance.state.get().error).toBeNull();
    expect(instance.getState().error).toBeNull();
  });

  it('holds a failed send with its request ID, the same data onError got', async () => {
    const { instance, onError, requestIDs } = await failingFirstSend();
    await sendIgnoringFailure(instance, 'first');

    expect(instance.state.get().status).toBe('error');
    expect(instance.state.get().error).toEqual({
      errorType: OnErrorType.MESSAGE_COMMUNICATION,
      message: SEND_ERROR_MESSAGE,
      otherData: expect.any(String),
      messageID: requestIDs[0],
    });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(instance.state.get().error).toEqual(onError.mock.calls[0][0]);
  });

  it('clears on the next send', async () => {
    const { instance } = await failingFirstSend();
    await sendIgnoringFailure(instance, 'first');
    await act(() => instance.messaging.send('second'));

    expect(instance.state.get().error).toBeNull();
    expect(instance.state.get().status).toBe('ready');
  });

  // @covers instance.messaging.failTurn instance.messaging.restartConversation
  it('holds the error failTurn names, and clears on restart', async () => {
    const { instance, requestIDs } = await failingFirstSend();
    await sendIgnoringFailure(instance, 'first');
    await act(() => instance.messaging.send('second'));
    await act(() =>
      instance.messaging.failTurn({
        error: { message: 'Contract stream closed', otherData: 'detail' },
      })
    );

    expect(instance.state.get().status).toBe('error');
    expect(instance.state.get().error).toEqual(
      expect.objectContaining({
        message: 'Contract stream closed',
        otherData: 'detail',
        messageID: requestIDs[1],
      })
    );

    await act(() => instance.messaging.restartConversation());
    expect(instance.state.get().error).toBeNull();
    expect(instance.state.get().status).not.toBe('error');
  });
});

// @covers instance.messaging.clearError state.error state.status state.messages
describe('messaging.clearError', () => {
  contractSetup();

  it('clears a failed send, keeping the failed message and its mark', async () => {
    const { instance, requestIDs } = await failingFirstSend();
    await sendIgnoringFailure(instance, 'first');
    expect(instance.state.get().status).toBe('error');

    await act(async () => {
      instance.messaging.clearError();
    });

    expect(instance.state.get().status).toBe('ready');
    expect(instance.state.get().error).toBeNull();
    const failed = instance
      .getState()
      .messages.find((message) => message.id === requestIDs[0]);
    expect(failed.history.error_state).toBe(MessageErrorState.FAILED);
  });

  it('does nothing with no error', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    const before = instance.state.get();

    await act(async () => {
      instance.messaging.clearError();
    });

    expect(instance.state.get()).toBe(before);
  });
});
