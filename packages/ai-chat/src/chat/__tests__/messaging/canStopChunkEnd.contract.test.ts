/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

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
} from '../helpers/contract';

// @covers state.canStop instance.state.select instance.messaging.addMessageChunk
describe('canStop when a chunk stream ends', () => {
  contractSetup();

  it('never turns true again when the reply ends in a part it can’t interrupt', async () => {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const turn = await startSend(instanceSender(instance, backend), 'hello');
    const values: boolean[] = [];
    instance.state.select(
      (state) => state.canStop,
      (value) => values.push(value)
    );

    await addChunk(
      instance,
      partialText('r1', 'a', 'Hello', { cancellable: true })
    );
    expect(instance.state.get().canStop).toBe(true);
    await addChunk(
      instance,
      partialText('r1', 'b', 'More', { cancellable: false })
    );
    expect(instance.state.get().canStop).toBe(false);
    await addChunk(
      instance,
      finalChunk('r1', [textItem('Hello', 'a'), textItem('More', 'b')])
    );
    await finishSend(turn);

    expect(instance.state.get().canStop).toBe(false);
    expect(values).toEqual([true, false]);
  });
});
