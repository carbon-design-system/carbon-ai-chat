/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  BusEventType,
  MessageErrorState,
  MessageResponseTypes,
  OnErrorData,
  OnErrorType,
  PublicConfigMessaging,
} from '../../../aiChatEntry';
import {
  ContractDriver,
  DriverFactory,
  SEND_ERROR_MESSAGE,
  StartedSend,
  advance,
  contractChat,
  contractSetup,
  countChatReady,
  describeShared,
  fakeBackend,
  finishSend,
  startSend,
} from '../helpers/contract';

/** What a send's promise settled with. */
type Outcome = { resolved: true } | { resolved: false; error: unknown };

/** Records how a send in flight settles, so its rejection is always handled. */
function outcomeOf(started: StartedSend): Promise<Outcome> {
  return started.done.then(
    (): Outcome => ({ resolved: true }),
    (error: unknown): Outcome => ({ resolved: false, error })
  );
}

/** The error state the chat wrote on a message in state. */
function errorStateOf(chat: ContractDriver, id: string) {
  return chat.messages().find((message) => message.id === id)?.history
    ?.error_state;
}

// @covers config.messaging.customSendMessage state.status
// @covers config.onError state.isMessageLoadingCounter
describeShared('a send that never settles', (makeDriver) => {
  it('waits in submitted with no abort and no error, however long it takes', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    vi.useFakeTimers();
    const started = await startSend(chat, 'hello');
    let settled = false;
    void started.done.finally(() => {
      settled = true;
    });
    await advance(24 * 60 * 60 * 1000);
    expect(started.sent.options.signal.aborted).toBe(false);
    expect(chat.status()).toBe('submitted');
    expect(errorStateOf(chat, started.sent.request.id)).toBeUndefined();
    expect(errors).toEqual([]);
    expect(settled).toBe(false);

    // The host still ends the turn, whenever it settles.
    await finishSend(started);
    expect(chat.status()).toBe('ready');
  });
});

// @covers config.messaging.customSendMessage state.status state.messages
// @covers export.aiChatEntry.MessageErrorState instance.send
// @covers response-type.inline_error
describeShared('send failure', (makeDriver) => {
  async function failedSend(
    chat: ContractDriver,
    error: unknown,
    options?: { silent?: boolean }
  ) {
    const started = await startSend(chat, 'hello', options);
    const outcome = outcomeOf(started);
    await act(async () => {
      started.sent.reject(error);
      await outcome;
    });
    return { started, settled: await outcome };
  }

  it('rejects the send with the rejection text when customSendMessage rejects', async () => {
    const chat = await makeDriver();
    const { settled } = await failedSend(chat, 'backend down');
    expect(settled.resolved).toBe(false);
    expect((settled as { error: Error }).error).toBeInstanceOf(Error);
    expect((settled as { error: Error }).error.message).toBe('backend down');
  });

  it('marks the request failed and reads error', async () => {
    const chat = await makeDriver();
    const { started } = await failedSend(chat, 'backend down');
    expect(chat.status()).toBe('error');
    expect(chat.messages().map((message) => message.id)).toEqual([
      started.sent.request.id,
    ]);
    expect(errorStateOf(chat, started.sent.request.id)).toBe(
      MessageErrorState.FAILED
    );
  });

  it('adds an inline error response after a silent send fails', async () => {
    const chat = await makeDriver();
    const { started } = await failedSend(chat, 'backend down', {
      silent: true,
    });
    const messages = chat.messages();
    expect(messages).toHaveLength(2);
    expect(messages[0].id).toBe(started.sent.request.id);
    const reply = messages[1] as {
      output?: { generic?: { response_type: string }[] };
    };
    expect(reply.output.generic.map((item) => item.response_type)).toEqual([
      MessageResponseTypes.INLINE_ERROR,
    ]);
  });

  it('adds no inline error response after a visible send fails', async () => {
    const chat = await makeDriver();
    await failedSend(chat, 'backend down');
    expect(chat.messages()).toHaveLength(1);
  });

  it('leaves error for submitted on the next send, and ready once it settles', async () => {
    const chat = await makeDriver();
    await failedSend(chat, 'backend down');
    const next = await startSend(chat, 'again');
    expect(chat.status()).toBe('submitted');
    await finishSend(next);
    await waitFor(() => expect(chat.status()).toBe('ready'));
    expect(errorStateOf(chat, next.sent.request.id)).toBeUndefined();
  });
});

/** Makes a driver whose `onError` records each call. */
async function driverWithOnError(
  makeDriver: DriverFactory,
  messaging: Partial<PublicConfigMessaging> = {}
): Promise<{ chat: ContractDriver; errors: OnErrorData[] }> {
  const errors: OnErrorData[] = [];
  const chat = await makeDriver({
    onError: (data) => {
      errors.push(data);
    },
    messaging,
  });
  return { chat, errors };
}

// @covers config.onError export.aiChatEntry.OnErrorType
// @covers config.messaging.customSendMessage
describeShared('onError for messaging failures', (makeDriver) => {
  // `main` reports a failed send without a `messageID`. The
  // approved addition gives it the sent request's ID.

  /** Rejects one send; returns its rejection and the sent request's ID. */
  async function rejectSendWithID(
    chat: ContractDriver,
    error: unknown
  ): Promise<{ rejection: unknown; messageID: string }> {
    const started = await startSend(chat, 'hello');
    const outcome = outcomeOf(started);
    await act(async () => {
      started.sent.reject(error);
      await outcome;
    });
    const settled = await outcome;
    return {
      rejection: 'error' in settled ? settled.error : undefined,
      messageID: started.sent.request.id,
    };
  }

  async function rejectSend(
    chat: ContractDriver,
    error: unknown
  ): Promise<unknown> {
    return (await rejectSendWithID(chat, error)).rejection;
  }

  it('reports a string rejection as MESSAGE_COMMUNICATION with the string as otherData', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    const { messageID } = await rejectSendWithID(chat, 'backend down');
    expect(errors).toEqual([
      {
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        message: SEND_ERROR_MESSAGE,
        otherData: 'backend down',
        messageID,
      },
    ]);
  });

  it('reports an Error rejection with its message as otherData and in the send rejection', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    const { rejection, messageID } = await rejectSendWithID(
      chat,
      new Error('backend down')
    );
    expect(errors).toEqual([
      {
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        message: SEND_ERROR_MESSAGE,
        otherData: 'backend down',
        messageID,
      },
    ]);
    expect((rejection as Error).message).toBe('backend down');
  });

  it('uses the default failure text for an Error with an empty message', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    const first = await rejectSendWithID(chat, undefined);
    const fallback = (first.rejection as Error).message;
    expect(fallback).toEqual(expect.any(String));
    expect(fallback).not.toBe('');

    const second = await rejectSendWithID(chat, new Error(''));
    expect((second.rejection as Error).message).toBe(fallback);
    expect(errors).toEqual([
      {
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        message: SEND_ERROR_MESSAGE,
        otherData: fallback,
        messageID: first.messageID,
      },
      {
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        message: SEND_ERROR_MESSAGE,
        otherData: fallback,
        messageID: second.messageID,
      },
    ]);
  });

  it('reports a non-Error object rejection with its JSON as otherData', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    const rejection = await rejectSend(chat, { code: 503 });
    expect(errors.map((error) => error.otherData)).toEqual(['{"code":503}']);
    expect((rejection as Error).message).toBe('{"code":503}');
  });

  it('reports one error per failed send', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    await rejectSend(chat, 'first');
    await rejectSend(chat, 'second');
    expect(errors.map((error) => error.otherData)).toEqual(['first', 'second']);
  });

  it('reports nothing while a send succeeds', async () => {
    const { chat, errors } = await driverWithOnError(makeDriver);
    await finishSend(await startSend(chat, 'hello'));
    expect(errors).toEqual([]);
  });
});

// @covers config.onError export.aiChatEntry.OnErrorType state.status
// @covers event.chat:ready config.openChatByDefault state.messages
// @covers export.aiChatEntry.MessageErrorState event.pre:send
describe('a failed welcome request', () => {
  contractSetup();

  it('reports MESSAGE_COMMUNICATION, reads error, and still fires chat:ready', async () => {
    const ready = countChatReady();
    const backend = fakeBackend();
    const errors: OnErrorData[] = [];
    const { instance } = await contractChat({
      openChatByDefault: true,
      onError: (data) => {
        errors.push(data);
      },
      messaging: { customSendMessage: backend.customSendMessage },
      onBeforeRender: ready.onBeforeRender,
    });
    const sent = await backend.next();
    await act(async () => {
      sent.reject('welcome failed');
    });
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(errors).toEqual([
      {
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        message: SEND_ERROR_MESSAGE,
        otherData: 'welcome failed',
        messageID: sent.request.id,
      },
    ]);
    expect(instance.getState().status).toBe('error');
    const [welcome] = instance.getState().messages;
    expect(welcome.id).toBe(sent.request.id);
    expect(welcome.history?.error_state).toBe(MessageErrorState.FAILED);
    // The welcome request is silent, but its failure adds no inline error
    // response.
    expect(instance.getState().messages).toHaveLength(1);
  });

  it('reports only MESSAGE_COMMUNICATION after a throwing pre:send handler, reads error, and still fires chat:ready', async () => {
    const ready = countChatReady();
    const backend = fakeBackend();
    const errors: OnErrorData[] = [];
    const { instance } = await contractChat({
      openChatByDefault: true,
      onError: (data) => {
        errors.push(data);
      },
      messaging: { customSendMessage: backend.customSendMessage },
      onBeforeRender: (chatInstance) => {
        ready.onBeforeRender(chatInstance);
        chatInstance.on({
          type: BusEventType.PRE_SEND,
          handler: () => {
            throw new Error('welcome handler failed');
          },
        });
      },
    });
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(errors).toEqual([
      {
        errorType: OnErrorType.MESSAGE_COMMUNICATION,
        message: SEND_ERROR_MESSAGE,
        otherData: 'welcome handler failed',
      },
    ]);
    expect(instance.getState().status).toBe('error');
    expect(backend.requests).toHaveLength(0);
    const messages = instance.getState().messages;
    expect(messages).toHaveLength(1);
    expect(messages[0].history?.error_state).toBe(MessageErrorState.FAILED);
  });
});
