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
  MessageErrorState,
  PageObjectId,
  type StructuredData,
} from '../../../aiChatEntry';
import {
  click,
  contractChat,
  contractSetup,
  DANA,
  deferred,
  fakeDesk,
  getByTestId,
  mainPanelText,
  typeText,
} from '../helpers/contract';

describe('public composer agent file ownership', () => {
  contractSetup();

  it('stages a public file with the joined desk, sends it with the real composer, and stays uploading until the desk reports it done', async () => {
    const desk = fakeDesk();
    const onFileUpload = vi.fn(async (): Promise<StructuredData> => ({
      fields: [],
    }));
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      upload: { onFileUpload },
      serviceDeskFactory: desk.factory,
    });
    let fileID: string;
    try {
      await act(async () => {
        await mount.instance.serviceDesk.startConversation();
        await desk.callback().agentJoined(DANA);
        desk.callback().updateCapabilities({
          allowFileUploads: true,
          allowMultipleFileUploads: true,
        });
      });
      const file = new File(['owned'], 'agent-notes.txt', {
        type: 'text/plain',
      });
      await act(async () => {
        fileID = (await mount.instance.messaging.addFile(file)).id;
      });
      // The desk takes the file; the assistant upload callback never runs.
      expect(desk.desk.filesSelectedForUpload).toHaveBeenCalledWith([
        expect.objectContaining({ id: fileID, file }),
      ]);
      expect(onFileUpload).not.toHaveBeenCalled();
      expect(mount.instance.state.get().pendingUploads).toEqual([
        expect.objectContaining({ id: fileID, file, status: 'complete' }),
      ]);
      expect(mount.instance.state.get().humanAgent.isUploadingFile).toBe(false);

      await typeText('Here are the agent notes');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() =>
        expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
      );
      const [message, , additionalData] =
        desk.desk.sendMessageToAgent.mock.calls[0];
      expect(message.input.text).toBe('Here are the agent notes');
      expect(additionalData.filesToUpload).toEqual([
        expect.objectContaining({ id: fileID, file }),
      ]);
      expect(mount.instance.state.get().pendingUploads).toEqual([]);
      expect(mount.instance.state.get().humanAgent.isUploadingFile).toBe(true);

      await act(() => desk.callback().setFileUploadStatus(fileID));
      expect(mount.instance.state.get().humanAgent.isUploadingFile).toBe(false);
      await waitFor(() =>
        expect(mount.instance.state.get().status).toBe('ready')
      );
    } finally {
      try {
        await act(() => mount.instance.serviceDesk.endConversation());
      } finally {
        await act(async () => mount.unmount());
      }
    }
  });
});

// @covers instance.messaging.addFile config.serviceDeskFactory state.messages
describe('an agent send that fails', () => {
  contractSetup();

  const FAILED = 'Contract send failed';

  /** Opens a joined agent chat with one file staged for the next send. */
  async function chatWithFile() {
    const desk = fakeDesk();
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      serviceDeskFactory: desk.factory,
      strings: { errors_singleMessage: FAILED },
    });
    let fileID: string;
    await act(async () => {
      await instance.serviceDesk.startConversation();
      await desk.callback().agentJoined(DANA);
      desk.callback().updateCapabilities({ allowFileUploads: true });
      ({ id: fileID } = await instance.messaging.addFile(
        new File(['owned'], 'agent-notes.txt', { type: 'text/plain' })
      ));
    });
    const errorOf = (id: string) =>
      instance.state.get().messages.find((message) => message.id === id)
        ?.history?.error_state;
    return { desk, instance, fileID, errorOf };
  }

  it('shows the error on the text when the send has text and a file', async () => {
    const { desk, instance, fileID, errorOf } = await chatWithFile();
    desk.desk.sendMessageToAgent.mockRejectedValueOnce(new Error('refused'));
    await typeText('Here are the agent notes');
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() => expect(instance.state.get().status).toBe('error'));
    const [sent] = desk.desk.sendMessageToAgent.mock.calls[0];
    expect(errorOf(sent.id)).toBe(MessageErrorState.FAILED);
    expect(errorOf(fileID)).toBeUndefined();
    await waitFor(() => expect(mainPanelText()).toContain(FAILED));
  });

  it('shows the same error on the file when the send holds only a file', async () => {
    const { desk, instance, fileID, errorOf } = await chatWithFile();
    desk.desk.sendMessageToAgent.mockRejectedValueOnce(new Error('refused'));
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() => expect(instance.state.get().status).toBe('error'));
    expect(errorOf(fileID)).toBe(MessageErrorState.FAILED);
    await waitFor(() => expect(mainPanelText()).toContain(FAILED));
  });

  it("keeps a file's own upload error when the send that holds only that file then succeeds", async () => {
    const { desk, instance, fileID, errorOf } = await chatWithFile();
    const release = deferred();
    desk.desk.sendMessageToAgent.mockReturnValueOnce(release.promise);
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    await act(() => desk.callback().setFileUploadStatus(fileID, true));
    await act(async () => release.resolve());
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    expect(errorOf(fileID)).toBe(MessageErrorState.FAILED);
  });
});
