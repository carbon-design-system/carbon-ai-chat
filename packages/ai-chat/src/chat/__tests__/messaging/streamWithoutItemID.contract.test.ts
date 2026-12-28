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
  ChatInstance,
  CompleteItemChunk,
  MessageResponseTypes,
  MessageState,
} from '../../../aiChatEntry';
import {
  addChunk,
  contractChat,
  contractSetup,
  fakeBackend,
  finalChunk,
  instanceSender,
  mainPanelText,
  partialText,
  pause,
  startSend,
  textItem,
  upsertText,
} from '../helpers/contract';

/** An open chat with no welcome request, and the backend its sends reach. */
async function openChat() {
  const backend = fakeBackend();
  const { instance } = await contractChat({
    openChatByDefault: true,
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  return { instance, backend };
}

/** A text `complete_item` chunk whose item has no ID. */
function completeTextWithoutID(
  responseID: string,
  text: string
): CompleteItemChunk {
  return {
    streaming_metadata: { response_id: responseID },
    complete_item: { response_type: MessageResponseTypes.TEXT, text },
  };
}

/** The IDs `state.messageItems` gives one message's items, in order. */
function itemIDsOf(instance: ChatInstance, messageID: string): string[] {
  return (instance.getState().messageItems ?? [])
    .filter((item) => item.messageID === messageID)
    .map(({ id }) => id);
}

// @covers instance.messaging.addMessageChunk state.messageItems
describe('the list draws a stream without streaming_metadata.id', () => {
  contractSetup();

  it('shows the text as it streams, at its complete_item, and at its final_response', async () => {
    const { instance } = await openChat();
    await addChunk(instance, partialText('r1', undefined, 'Streamed '));
    await addChunk(instance, partialText('r1', undefined, 'part'));
    await waitFor(() => expect(mainPanelText()).toContain('Streamed part'));
    await addChunk(instance, completeTextWithoutID('r1', 'Whole item'));
    await waitFor(() => expect(mainPanelText()).toContain('Whole item'));
    await addChunk(instance, finalChunk('r1', [textItem('Final text')]));
    await waitFor(() => expect(mainPanelText()).toContain('Final text'));
    expect(mainPanelText()).not.toContain('Whole item');
  });

  it('keeps showing the item when no final_response follows', async () => {
    const { instance } = await openChat();
    await addChunk(instance, partialText('r1', undefined, 'Never '));
    await addChunk(instance, completeTextWithoutID('r1', 'Never finalized'));
    await waitFor(() => expect(mainPanelText()).toContain('Never finalized'));
    // A short wait proves nothing takes the item away again.
    await pause();
    expect(mainPanelText()).toContain('Never finalized');
  });

  it('shows a complete_item that is the first chunk', async () => {
    const { instance } = await openChat();
    await addChunk(instance, completeTextWithoutID('r1', 'Only chunk'));
    await waitFor(() => expect(mainPanelText()).toContain('Only chunk'));
  });

  it('shows each of two such streams, and each final_response', async () => {
    const { instance } = await openChat();
    await addChunk(instance, partialText('r1', undefined, 'First stream'));
    await addChunk(instance, partialText('r2', undefined, 'Second stream'));
    await waitFor(() => {
      expect(mainPanelText()).toContain('First stream');
      expect(mainPanelText()).toContain('Second stream');
    });
    await addChunk(instance, finalChunk('r1', [textItem('First final')]));
    await waitFor(() => expect(mainPanelText()).toContain('First final'));
    expect(mainPanelText()).toContain('Second stream');
    await addChunk(instance, finalChunk('r2', [textItem('Second final')]));
    await waitFor(() => expect(mainPanelText()).toContain('Second final'));
    expect(mainPanelText()).toContain('First final');
  });

  it('shows such an item beside an item that has an ID', async () => {
    const { instance } = await openChat();
    await addChunk(instance, partialText('r1', 'a', 'Named item'));
    await addChunk(instance, partialText('r1', undefined, 'Unnamed item'));
    await waitFor(() => {
      expect(mainPanelText()).toContain('Named item');
      expect(mainPanelText()).toContain('Unnamed item');
    });
  });

  it('keeps the streamed text on screen after a stop', async () => {
    const { instance, backend } = await openChat();
    const started = await startSend(instanceSender(instance, backend), 'go');
    await addChunk(instance, partialText('r1', undefined, 'Stopped part'));
    await waitFor(() => expect(mainPanelText()).toContain('Stopped part'));
    await act(async () => {
      await instance.messaging.stop();
      await started.done;
    });
    // A short wait proves the stop doesn't take the text away.
    await pause();
    expect(mainPanelText()).toContain('Stopped part');
  });

  it("gives a response's only item the same ID in messageItems before and after its final_response", async () => {
    const { instance } = await openChat();
    await addChunk(instance, partialText('r1', undefined, 'Streamed'));
    const streaming = itemIDsOf(instance, 'r1');
    expect(streaming).toHaveLength(1);
    await addChunk(instance, finalChunk('r1', [textItem('Final')]));
    expect(itemIDsOf(instance, 'r1')).toEqual(streaming);
  });

  it('adds a later chunk to the item that a streaming upsertMessage replaced', async () => {
    const { instance } = await openChat();
    await addChunk(instance, partialText('r1', undefined, 'Streamed'));
    await upsertText(instance, 'r1', MessageState.STREAMING, 'Upserted');
    await waitFor(() => expect(mainPanelText()).toContain('Upserted'));
    await addChunk(instance, partialText('r1', undefined, ' and more'));
    await waitFor(() => expect(mainPanelText()).toContain('Upserted and more'));
    expect(itemIDsOf(instance, 'r1')).toHaveLength(1);
  });
});
