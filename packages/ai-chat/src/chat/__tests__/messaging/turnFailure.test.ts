/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * `instance.messaging.failTurn()` with writes that arrive late: a chunk for an
 * older turn, a chunk for the failed turn itself, a retry after the host
 * removes the failed response, and a silent send with no response.
 */

import { waitFor } from '@testing-library/react';
import { resolvablePromise } from '../../../sdk/utils/resolvablePromise.js';
import { MessageState } from '../../../types/config/MessagingConfig.js';
import type { ChatInstance } from '../../../types/instance/ChatInstance.js';
import { ViewType } from '../../../types/instance/apiTypes.js';
import { MessageErrorState } from '../../../types/messaging/LocalMessageItem.js';
import {
  MessageResponseTypes,
  type Message,
  type MessageRequest,
  type MessageResponse,
} from '../../../types/messaging/Messages.js';
import {
  createBaseConfig,
  renderChatAndGetInstance,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat.js';

type Stream = 'chunk' | 'upsert';

interface Turn {
  request: MessageRequest;
  signal: AbortSignal;
}

type CustomSendMessage = (
  request: MessageRequest,
  options: { signal: AbortSignal },
  instance: ChatInstance
) => Promise<void>;

/**
 * A host that streams one partial response per request, unless `stream` is
 * `'none'`. With `resolve`, its `customSendMessage` resolves right after;
 * otherwise it waits on that turn's hold.
 */
function host(stream: Stream | 'none', { resolve }: { resolve: boolean }) {
  const turns: Turn[] = [];
  const holds: ReturnType<typeof resolvablePromise<void>>[] = [];
  const sender = {
    turns,
    holds,
    customSendMessage: (async (request, { signal }, instance) => {
      turns.push({ request, signal });
      const hold = resolvablePromise<void>();
      holds.push(hold);
      if (stream !== 'none') {
        await writePartial(
          instance,
          stream,
          request,
          `response-${turns.length}`,
          'Partial'
        );
      }
      if (!resolve) {
        await hold;
      }
    }) as CustomSendMessage,
  };
  return sender;
}

async function writePartial(
  instance: ChatInstance,
  stream: Stream,
  request: MessageRequest,
  responseID: string,
  text: string
) {
  if (stream === 'chunk') {
    await instance.messaging.addMessageChunk({
      streaming_metadata: { response_id: responseID },
      partial_item: {
        response_type: MessageResponseTypes.TEXT,
        text,
        streaming_metadata: { id: 'item-1' },
      },
    });
    return;
  }
  await instance.messaging.upsertMessage(
    responseID,
    MessageState.STREAMING,
    (): MessageResponse => ({
      id: responseID,
      request_id: request.id,
      output: {
        generic: [{ response_type: MessageResponseTypes.TEXT, text }],
      },
    })
  );
}

async function chatWith(sender: { customSendMessage: CustomSendMessage }) {
  const instance = await renderChatAndGetInstance({
    ...createBaseConfig(),
    messaging: {
      skipWelcome: true,
      customSendMessage: (request, options, chat) =>
        sender.customSendMessage(request, options, chat),
    },
  });
  // Open the window first, so sends queue in the order made.
  await instance.changeView(ViewType.MAIN_WINDOW);
  await waitFor(() => expect(instance.state.get().status).toBe('ready'));
  return instance;
}

function messageOf(instance: ChatInstance, id: string) {
  return instance.state.get().messages.find((item) => item.id === id) as
    Message | undefined;
}

function textOf(instance: ChatInstance, responseID: string) {
  return (
    messageOf(instance, responseID) as MessageResponse
  )?.output.generic.map((item) => 'text' in item && item.text);
}

/** Sends one message whose response streams on after the send resolves. */
async function streamingTurn(stream: Stream) {
  const sender = host(stream, { resolve: true });
  const instance = await chatWith(sender);
  await instance.messaging.send('Hello');
  await waitFor(() => expect(instance.state.get().status).toBe('streaming'));
  return { sender, instance, request: sender.turns[0].request };
}

describe('messaging.failTurn with late writes', () => {
  beforeEach(() => {
    setupBeforeEach();
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(setupAfterEach);

  it('fails an older turn from a late chunk that lands during a newer turn, leaving the newer one alone', async () => {
    // The first turn streams by chunk and finishes; the second holds, so it
    // stays the current request when a late chunk for the first turn's
    // response arrives.
    const holdSecond = resolvablePromise<void>();
    const turns: Turn[] = [];
    const sender = {
      customSendMessage: (async (request, { signal }, instance) => {
        turns.push({ request, signal });
        if (turns.length === 1) {
          await instance.messaging.addMessageChunk({
            streaming_metadata: { response_id: 'response-1' },
            partial_item: {
              response_type: MessageResponseTypes.TEXT,
              text: 'One',
              streaming_metadata: { id: 'item-1' },
            },
          });
          await instance.messaging.addMessageChunk({
            final_response: {
              id: 'response-1',
              request_id: request.id,
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.TEXT,
                    text: 'One',
                    streaming_metadata: { id: 'item-1' },
                  },
                ],
              },
            },
          });
          return;
        }
        await holdSecond;
      }) as CustomSendMessage,
    };
    const instance = await chatWith(sender);
    await instance.messaging.send('First');
    const second = instance.messaging.send('Second');
    await waitFor(() => expect(turns).toHaveLength(2));
    const [first, next] = turns;
    await instance.messaging.addMessageChunk({
      streaming_metadata: {
        response_id: 'response-1',
        request_id: first.request.id,
      },
      partial_item: {
        response_type: MessageResponseTypes.TEXT,
        text: ' late',
        streaming_metadata: { id: 'item-2' },
      },
    });

    await instance.messaging.failTurn({ messageID: 'response-1' });

    expect(instance.state.get().error.messageID).toBe(first.request.id);
    // The late chunk ran while the second turn was current, but the abort is
    // not the second turn's.
    expect(next.signal.aborted).toBe(false);
    holdSecond.doResolve();
    await second;
  });

  it('shows an inline error for a silent send that fails with no response', async () => {
    const sender = host('none', { resolve: false });
    const instance = await chatWith(sender);
    const sending = instance.messaging.send('Hello', { silent: true });
    await waitFor(() => expect(sender.turns).toHaveLength(1));

    await instance.messaging.failTurn();

    await expect(sending).rejects.toThrow('The turn was marked failed.');
    // A silent send has no message to mark, so the failure needs its own
    // inline error.
    const inlineErrors = instance.state
      .get()
      .messages.filter((message) =>
        (message as MessageResponse).output?.generic?.some(
          (item) => item.response_type === MessageResponseTypes.INLINE_ERROR
        )
      );
    expect(inlineErrors).toHaveLength(1);
  });

  it("drops a late chunk that names the failed turn's request, keeping the failure mark", async () => {
    const { instance, request } = await streamingTurn('chunk');
    await instance.messaging.failTurn();

    // The chunk names its request, so the chat knows it's the failed turn's
    // own response.
    await instance.messaging
      .addMessageChunk({
        streaming_metadata: {
          response_id: 'response-1',
          request_id: request.id,
        },
        partial_item: {
          response_type: MessageResponseTypes.TEXT,
          text: ' and more',
          streaming_metadata: { id: 'item-1' },
        },
      })
      .catch((): void => undefined);

    expect(textOf(instance, 'response-1')).toEqual(['Partial']);
    expect(instance.state.get().status).toBe('error');
    expect(messageOf(instance, 'response-1').history.error_state).toBe(
      MessageErrorState.FAILED_WHILE_STREAMING
    );
  });

  it('drops the failure mark once the host removes the response, so a retry under its ID streams clean', async () => {
    const { instance, request } = await streamingTurn('upsert');
    await instance.messaging.failTurn();
    await instance.messaging.removeMessages(['response-1']);

    await writePartial(instance, 'upsert', request, 'response-1', 'Retry');

    expect(textOf(instance, 'response-1')).toEqual(['Retry']);
    expect(
      messageOf(instance, 'response-1').history?.error_state
    ).toBeUndefined();
  });
});
