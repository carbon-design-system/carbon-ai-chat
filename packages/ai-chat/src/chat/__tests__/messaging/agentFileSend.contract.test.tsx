/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';
import { PageObjectId, type StructuredData } from '../../../aiChatEntry';
import {
  accessibleName,
  byRole,
  click,
  contractChat,
  contractSetup,
  DANA,
  fakeDesk,
  getByTestId,
  isDisabled,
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

  it('shows a file the desk rejects before send as failed, with its reason and a remove button', async () => {
    const desk = fakeDesk();
    const mount = await contractChat({
      openChatByDefault: true,
      strings: {
        fileSharing_removeButtonTitleWithName: 'Desk remove {filename}',
      },
      messaging: { skipWelcome: true },
      upload: { onFileUpload: vi.fn() },
      serviceDeskFactory: desk.factory,
    });
    try {
      await act(async () => {
        await mount.instance.serviceDesk.startConversation();
        await desk.callback().agentJoined(DANA);
        desk.callback().updateCapabilities({
          allowFileUploads: true,
          allowMultipleFileUploads: true,
        });
      });
      const file = new File(['big'], 'too-big.txt', { type: 'text/plain' });
      let fileID: string;
      await act(async () => {
        fileID = (await mount.instance.messaging.addFile(file)).id;
      });
      await act(() =>
        desk.callback().setFileUploadStatus(fileID, true, 'Desk size limit')
      );

      expect(mount.instance.state.get().pendingUploads).toEqual([
        expect.objectContaining({
          id: fileID,
          status: 'error',
          errorMessage: 'Desk size limit',
        }),
      ]);
      await waitFor(() => {
        const chip = deepQuerySelector(
          document,
          'cds-aichat-file-upload-item'
        ) as HTMLElement;
        expect(chip.getAttribute('aria-invalid')).toBe('true');
        expect(accessibleName(chip)).toContain('Desk size limit');
      });
      expect(byRole('button', 'Desk remove too-big.txt')).toBeTruthy();
      expect(isDisabled(getByTestId(PageObjectId.INPUT_SEND))).toBe(true);
    } finally {
      try {
        await act(() => mount.instance.serviceDesk.endConversation());
      } finally {
        await act(async () => mount.unmount());
      }
    }
  });
});
