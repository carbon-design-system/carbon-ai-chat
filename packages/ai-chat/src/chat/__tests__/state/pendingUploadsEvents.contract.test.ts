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
  PageObjectId,
  type BusEventStateChange,
  type ChatInstance,
  type PublicConfig,
  type StructuredData,
} from '../../../aiChatEntry';
import {
  DANA,
  addConnect,
  contractChat,
  contractSetup,
  deferred,
  fakeBackend,
  fakeDesk,
  getByTestId,
  openChat,
  recordEvents,
  typeText,
} from '../helpers/contract';

const FILE = new File(['x'], 'a.txt', { type: 'text/plain' });
const FILE_DATA: StructuredData = {
  fields: [{ id: 'file', type: 'text', value: 'a.txt' }],
};

/**
 * Records the `state:change` events that report a change of `pendingUploads`,
 * each as the number of files before and after it.
 */
function uploadChanges(instance: ChatInstance) {
  const recorder = recordEvents(instance, [BusEventType.STATE_CHANGE]);
  return () =>
    recorder
      .of<BusEventStateChange>(BusEventType.STATE_CHANGE)
      .filter(
        ({ previousState, newState }) =>
          previousState.pendingUploads !== newState.pendingUploads
      )
      .map(({ previousState, newState }) => [
        previousState.pendingUploads.length,
        newState.pendingUploads.length,
      ]);
}

/** Opens a chat with a human agent that takes several files. */
async function openAgentChat() {
  const desk = fakeDesk();
  const { instance } = await openChat({
    serviceDeskFactory: desk.factory,
    serviceDesk: { skipConnectHumanAgentCard: true },
  });
  await addConnect(instance);
  await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
  await act(() => desk.callback().agentJoined(DANA));
  await act(async () =>
    desk.callback().updateCapabilities({
      allowFileUploads: true,
      allowMultipleFileUploads: true,
    })
  );
  return { desk, instance };
}

// @covers event.state:change state.pendingUploads
describe('state:change for pendingUploads', () => {
  contractSetup();

  it('does not fire for the welcome request or for a message with no files', async () => {
    const backend = fakeBackend({ autoResolve: true });
    let changes: ReturnType<typeof uploadChanges>;
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { customSendMessage: backend.customSendMessage },
      onBeforeRender: (chat) => {
        changes = uploadChanges(chat);
      },
    });
    // The welcome request has no text.
    await waitFor(() => expect(backend.texts()).toEqual(['']));
    await act(() => instance.send('A request'));
    expect(backend.texts()).toEqual(['', 'A request']);
    expect(changes()).toEqual([]);
  });

  it('fires when a file is added, finishes its upload, is sent, or is removed', async () => {
    const upload = deferred<StructuredData>();
    const { instance } = await contractChat({
      upload: { onFileUpload: () => upload.promise },
      messaging: { skipWelcome: true, customSendMessage: () => undefined },
    });
    const changes = uploadChanges(instance);

    await act(async () => {
      await instance.messaging.addFile(FILE);
    });
    expect(changes()).toEqual([[0, 1]]);

    await act(async () => upload.resolve(FILE_DATA));
    await waitFor(() =>
      expect(changes()).toEqual([
        [0, 1],
        [1, 1],
      ])
    );

    await act(() => instance.send('A request with a file'));
    expect(changes().slice(2)).toEqual([[1, 0]]);

    let id: string;
    await act(async () => {
      ({ id } = await instance.messaging.addFile(FILE));
    });
    await waitFor(() =>
      expect(instance.state.get().pendingUploads[0].status).toBe('complete')
    );
    await act(async () => instance.messaging.removeFile(id));
    expect(changes().slice(-1)).toEqual([[1, 0]]);
  });

  it('fires once for a message to a human agent, and only if it has a file', async () => {
    const { desk, instance } = await openAgentChat();
    const changes = uploadChanges(instance);
    const sendToAgent = async (text: string) => {
      const sent = desk.desk.sendMessageToAgent.mock.calls.length;
      await typeText(text);
      await act(async () => getByTestId(PageObjectId.INPUT_SEND).click());
      await waitFor(() =>
        expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(sent + 1)
      );
    };

    await sendToAgent('No file');
    expect(changes()).toEqual([]);

    await act(async () => {
      await instance.messaging.addFile(FILE);
    });
    await sendToAgent('With a file');
    expect(changes()).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('fires when a human agent rejects a file, unless the file is gone', async () => {
    const { desk, instance } = await openAgentChat();
    let removed: string;
    let kept: string;
    await act(async () => {
      ({ id: removed } = await instance.messaging.addFile(FILE));
      ({ id: kept } = await instance.messaging.addFile(FILE));
      instance.messaging.removeFile(removed);
    });
    const changes = uploadChanges(instance);

    await act(() => desk.callback().setFileUploadStatus(removed, true, 'No'));
    expect(changes()).toEqual([]);

    await act(() => desk.callback().setFileUploadStatus(kept, true, 'No'));
    expect(changes()).toEqual([[1, 1]]);
    expect(instance.state.get().pendingUploads[0].status).toBe('error');
  });

  it('keeps other state readable with a file whose public copy cannot be made', async () => {
    const { instance } = await contractChat({
      upload: {
        // The public copy freezes the data, and a typed array can't be frozen.
        onFileUpload: async () => ({
          user_defined: { bytes: new Uint8Array([1]) },
        }),
      },
      messaging: { skipWelcome: true, customSendMessage: () => undefined },
    });
    const events = recordEvents(instance, [BusEventType.STATE_CHANGE]);
    await act(async () => {
      await instance.messaging.addFile(FILE);
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    expect(events.types().length).toBeGreaterThan(0);
    expect(instance.state.get().status).toBe('ready');
  });

  it('reports no new messages with the status of a message that has no files', async () => {
    const config: PublicConfig = {
      openChatByDefault: true,
      messaging: { skipWelcome: true, customSendMessage: () => undefined },
    };
    const { instance, rerender } = await contractChat(config);
    const events = recordEvents(instance, [BusEventType.STATE_CHANGE]);
    // The new config fires no event, and neither does clearing the input's
    // files. The read moves the chat's snapshot to the state in between.
    await rerender({ ...config, assistantName: 'Another name' });
    expect(events.types()).toEqual([]);
    instance.state.get();
    await act(() => instance.send('A request'));

    const changes = events
      .of<BusEventStateChange>(BusEventType.STATE_CHANGE)
      .map(({ previousState, newState }) =>
        Object.keys(newState).filter(
          (key: keyof typeof newState) => previousState[key] !== newState[key]
        )
      );
    expect(changes.filter((keys) => keys.includes('status'))).toEqual([
      ['status'],
      ['status'],
    ]);
  });
});
