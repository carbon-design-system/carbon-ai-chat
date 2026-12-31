/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { MessageState } from '../../../aiChatEntry';
import {
  addChunk,
  contractChat,
  contractSetup,
  fakeBackend,
  finalChunk,
  finishSend,
  instanceSender,
  partialText,
  startSend,
  textItem,
  textResponse,
} from '../helpers/contract';

// @covers state.activeResponseId instance.messaging.upsertMessage
// @covers instance.messaging.addMessageChunk
describe('activeResponseId while a response streams', () => {
  contractSetup();

  it('keeps a streaming reply named after its send settles, and clears once it completes', async () => {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const activeResponseId = () => instance.state.get().activeResponseId;
    const turn = await startSend(instanceSender(instance, backend), 'hello');
    const upsert = (text: string, state: MessageState) =>
      act(() =>
        instance.messaging.upsertMessage('reply', state, () =>
          textResponse(text, 'reply', { request_id: turn.sent.request.id })
        )
      );

    await upsert('one', MessageState.STREAMING);
    await finishSend(turn);
    expect(activeResponseId()).toBe('reply');

    await upsert('one two', MessageState.STREAMING);
    expect(activeResponseId()).toBe('reply');

    await upsert('one two', MessageState.COMPLETE);
    expect(activeResponseId()).toBeNull();
  });

  it('names a response that streams with no send from its first chunk, and clears once it stops streaming', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    const activeResponseId = () => instance.state.get().activeResponseId;

    await addChunk(instance, partialText('pushed', 'item-1', 'hi'));
    expect(activeResponseId()).toBe('pushed');

    await addChunk(instance, finalChunk('pushed', [textItem('hi', 'item-1')]));
    expect(activeResponseId()).toBeNull();
  });
});
