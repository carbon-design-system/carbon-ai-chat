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
  EventInput,
  MessageInput,
  MessageInputType,
  MessageRequest,
} from '../../../aiChatEntry';
import {
  describeShared,
  finishSend,
  startSend,
  textResponse,
} from '../helpers/contract';

type EventRequest = MessageRequest<EventInput & MessageInput>;

/** An event message, as a host sends one to tell its backend something. */
function eventMessage(extra: Partial<EventRequest> = {}): EventRequest {
  return {
    input: {
      message_type: MessageInputType.EVENT,
      event: { name: 'page_view' },
    },
    ...extra,
  };
}

// @covers instance.messaging.send config.messaging.customSendMessage
// @covers export.aiChatEntry.MessageInputType
describeShared('event message sends', (makeDriver) => {
  it('keeps the thread_id an event message brings after a response with context', async () => {
    const chat = await makeDriver();
    await act(() =>
      chat.messaging.addMessage(
        textResponse('Hi', 'context-reply', { context: { step: 1 } })
      )
    );
    const event = await startSend(
      chat,
      eventMessage({ thread_id: 'side-thread' })
    );
    expect(event.sent.request.thread_id).toBe('side-thread');
    await finishSend(event);
    // A text send in the same spot goes to the main thread.
    const text = await startSend(chat, {
      thread_id: 'side-thread',
      input: { text: 'hello' },
    });
    expect(text.sent.request.thread_id).toBe('main');
  });
});
