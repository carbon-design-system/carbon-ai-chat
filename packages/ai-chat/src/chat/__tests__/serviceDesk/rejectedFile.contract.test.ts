/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { ChatInstance, PageObjectId } from '../../../aiChatEntry';
import {
  DANA,
  byRole,
  click,
  contractSetup,
  fakeDesk,
  getByTestId,
  isDisabled,
  openChat,
  typeText,
} from '../helpers/contract';

/** Each staged file's name and status, in order. */
const uploads = (instance: ChatInstance) =>
  instance.state
    .get()
    .pendingUploads.map(({ file, status }) => [file.name, status]);

const sendButton = () => getByTestId(PageObjectId.INPUT_SEND);

const pdf = (name: string) =>
  new File(['x'], name, { type: 'application/pdf' });

// @covers instance.messaging.addFile state.pendingUploads
describe('a staged file the service desk rejects', () => {
  contractSetup();

  it('can be removed, and then the draft and the other file send', async () => {
    const desk = fakeDesk();
    const { instance } = await openChat({
      serviceDeskFactory: desk.factory,
      strings: { fileSharing_removeButtonTitleWithName: 'Remove {filename}' },
    });
    await act(() => instance.serviceDesk.startConversation());
    await act(() => desk.callback().agentJoined(DANA));
    const kept = pdf('kept.pdf');
    await act(async () => {
      desk.callback().updateCapabilities({
        allowFileUploads: true,
        allowMultipleFileUploads: true,
      });
      await instance.messaging.addFile(kept);
      const { id } = await instance.messaging.addFile(pdf('rejected.pdf'));
      await desk.callback().setFileUploadStatus(id, true, 'Contract rejection');
    });
    await typeText('Here is the file');
    expect(uploads(instance)).toEqual([
      ['kept.pdf', 'complete'],
      ['rejected.pdf', 'error'],
    ]);
    // A failed file blocks sending until the user removes it.
    expect(isDisabled(sendButton())).toBe(true);

    await click(byRole('button', 'Remove rejected.pdf'));
    expect(uploads(instance)).toEqual([['kept.pdf', 'complete']]);
    await waitFor(() => expect(isDisabled(sendButton())).toBe(false));

    await click(sendButton());
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    const [message, , { filesToUpload }] =
      desk.desk.sendMessageToAgent.mock.calls[0];
    expect(message.input.text).toBe('Here is the file');
    expect(filesToUpload.map(({ file }) => file)).toEqual([kept]);
  });
});
