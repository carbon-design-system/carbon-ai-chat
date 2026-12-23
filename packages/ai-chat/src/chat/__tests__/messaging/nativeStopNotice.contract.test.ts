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
  CancellationReason,
  MessageResponse,
  MessageState,
} from '../../../aiChatEntry.js';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  finishSend,
  instanceSender,
  outputTexts,
  shownText,
  startSend,
  textResponse,
} from '../helpers/contract/index.js';

const strings = {
  input_stopResponse: 'Stop contract response',
  messages_requestCancelled: 'Contract request cancelled',
  messages_responseStopped: 'Contract response stopped',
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
  return { ...mount, sender: instanceSender(mount.instance, backend) };
}

// @covers instance.messaging.upsertMessage state.messages state.status
// @covers config.messaging.customSendMessage config.messaging.showStopButtonImmediately
// @covers config.strings event.stopStreaming

describe('native stream stop notices', () => {
  contractSetup();

  it.each([
    { explicitOwner: true, senderSettled: false },
    { explicitOwner: false, senderSettled: false },
    { explicitOwner: true, senderSettled: true },
    { explicitOwner: false, senderSettled: true },
  ])(
    'keeps one response after Stop (%j)',
    async ({ explicitOwner, senderSettled }) => {
      const { instance, sender } = await openChat();
      const started = await startSend(sender, 'hello');
      const response = textResponse('Partial answer', 'native-response', {
        ...(explicitOwner ? { request_id: started.sent.request.id } : {}),
      });
      response.output.generic[0].streaming_metadata = {
        id: 'native-item',
        cancellable: true,
      };
      await act(() =>
        instance.messaging.upsertMessage(
          response.id,
          MessageState.STREAMING,
          () => response
        )
      );
      if (senderSettled) {
        await finishSend(started);
      }
      await click(byRole('button', strings.input_stopResponse));
      await act(() => started.done);
      expect(started.sent.options.signal.reason).toBe(
        CancellationReason.STOP_STREAMING
      );
      expect(instance.getState().messages.map((message) => message.id)).toEqual(
        [started.sent.request.id, response.id]
      );
      expect(instance.getState().status).toBe('ready');
      expect(allByRole('button', strings.input_stopResponse)).toHaveLength(0);

      await act(() =>
        instance.messaging.upsertMessage(
          response.id,
          MessageState.COMPLETE,
          () => ({
            ...response,
            output: {
              generic: [
                {
                  ...response.output.generic[0],
                  streaming_metadata: {
                    id: 'native-item',
                    stream_stopped: true,
                  },
                },
              ],
            },
          })
        )
      );
      await waitFor(() =>
        expect(shownText(document.body)).toContain(
          strings.messages_responseStopped
        )
      );
      expect(shownText(document.body)).not.toContain(
        strings.messages_requestCancelled
      );
      expect(instance.getState().messages.map((message) => message.id)).toEqual(
        [started.sent.request.id, response.id]
      );
      const storedResponse = instance
        .getState()
        .messages.find(
          (message) => message.id === response.id
        ) as MessageResponse;
      expect(outputTexts(storedResponse)).toEqual(['Partial answer']);
    }
  );

  it.each([MessageState.COMPLETE, MessageState.ERROR])(
    'keeps the cancellation notice after an owned response reaches %s while the sender waits',
    async (state) => {
      const { instance, sender } = await openChat();
      const started = await startSend(sender, 'hello');
      const response = textResponse('Finished answer', 'finished-response', {
        request_id: started.sent.request.id,
      });
      await act(() =>
        instance.messaging.upsertMessage(
          response.id,
          MessageState.STREAMING,
          () => response
        )
      );
      await act(() =>
        instance.messaging.upsertMessage(response.id, state, () => response)
      );
      await click(byRole('button', strings.input_stopResponse));
      await act(() => started.done);
      const messages = instance.getState().messages;
      expect(messages.map((message) => message.id).slice(0, 2)).toEqual([
        started.sent.request.id,
        response.id,
      ]);
      expect(messages).toHaveLength(3);
      expect((messages[2] as MessageResponse).output.generic[0]).toMatchObject({
        response_type: 'system',
        title: strings.messages_requestCancelled,
      });
    }
  );

  it.each([false, true])(
    'keeps the request-canceled notice before its response starts (unrelated stream: %s)',
    async (unrelatedStream) => {
      const { instance, sender } = await openChat();
      if (unrelatedStream) {
        await act(() =>
          instance.messaging.upsertMessage(
            'unrelated',
            MessageState.STREAMING,
            () => textResponse('Unrelated answer', 'unrelated')
          )
        );
      }
      const started = await startSend(sender, 'hello');
      await click(byRole('button', strings.input_stopResponse));
      await act(() => started.done);
      const responses = instance
        .getState()
        .messages.filter(
          (message) =>
            message.id !== started.sent.request.id && message.id !== 'unrelated'
        ) as MessageResponse[];
      expect(responses).toHaveLength(1);
      expect(responses[0].output.generic[0]).toMatchObject({
        response_type: 'system',
        title: strings.messages_requestCancelled,
      });
      expect(instance.getState().status).toBe('ready');
      await waitFor(() =>
        expect(shownText(document.body)).toContain(
          strings.messages_requestCancelled
        )
      );
    }
  );
});
