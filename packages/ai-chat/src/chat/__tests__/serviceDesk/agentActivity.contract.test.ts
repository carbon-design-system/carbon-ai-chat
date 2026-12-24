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
  ErrorType,
  PageObjectId,
  PublicConfig,
  ScreenShareState,
  ServiceDeskPublicConfig,
} from '../../../aiChatEntry';
import {
  DANA,
  FakeDesk,
  byRole,
  click,
  contractChat,
  contractSetup,
  deferred,
  fakeBackend,
  fakeDesk,
  getByTestId,
  openChat,
  typeText,
} from '../helpers/contract';

const humanAgent = (instance: ChatInstance) => instance.state.get().humanAgent;

/** A desk whose screenShareStop is a mock too. */
function sharingDesk() {
  const screenShareStop = vi.fn(() => Promise.resolve());
  return { ...fakeDesk({ screenShareStop }), screenShareStop };
}

/** Opens the chat with the desk plugged in, starts an agent chat, and has Dana join. */
async function openAndJoin(desk: FakeDesk, config: Partial<PublicConfig> = {}) {
  const opened = await openChat({
    serviceDeskFactory: desk.factory,
    strings: STRINGS,
    ...config,
  });
  await act(() => opened.instance.serviceDesk.startConversation());
  await act(() => desk.callback().agentJoined(DANA));
  return opened;
}

const STRINGS = {
  agent_sharingAcceptButton: 'Contract share',
  agent_sharingDeclineButton: 'Contract decline',
};

// @covers state.humanAgent state.humanAgent.availability instance.serviceDesk.startConversation
describe('state.humanAgent.availability', () => {
  contractSetup();

  it('holds the wait the desk reports while connecting, and clears once the agent joins', async () => {
    const desk = fakeDesk();
    const { instance } = await openChat({ serviceDeskFactory: desk.factory });
    await act(() => instance.serviceDesk.startConversation());
    expect(humanAgent(instance).availability).toBeNull();

    await act(() =>
      desk.callback().updateAgentAvailability({ positionInQueue: 3 })
    );
    expect(humanAgent(instance).availability).toEqual({ positionInQueue: 3 });

    await act(() => desk.callback().agentJoined(DANA));
    expect(humanAgent(instance).availability).toBeNull();
  });
});

// @covers state.humanAgent state.humanAgent.isTyping
describe('state.humanAgent.isTyping', () => {
  contractSetup();

  it('follows the desk’s agentTyping calls', async () => {
    const desk = fakeDesk();
    const { instance } = await openAndJoin(desk);
    expect(humanAgent(instance).isTyping).toBe(false);

    await act(() => desk.callback().agentTyping(true));
    expect(humanAgent(instance).isTyping).toBe(true);

    await act(() => desk.callback().agentTyping(false));
    expect(humanAgent(instance).isTyping).toBe(false);
  });
});

// @covers state.humanAgent state.humanAgent.isUploadingFile instance.messaging.addFile
// @covers state.pendingUploads
describe('state.humanAgent.isUploadingFile', () => {
  contractSetup();

  it('is true from a send carrying a file until the desk reports the file done', async () => {
    const desk = fakeDesk();
    const { instance } = await openAndJoin(desk);
    await act(async () => {
      desk.callback().updateCapabilities({ allowFileUploads: true });
    });
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' });
    let id: string;
    await act(async () => {
      ({ id } = await instance.messaging.addFile(file));
    });
    // During an agent chat the file goes to the desk, not to onFileUpload.
    expect(desk.desk.filesSelectedForUpload).toHaveBeenCalledWith([
      expect.objectContaining({ id, file }),
    ]);
    expect(instance.state.get().pendingUploads).toEqual([
      expect.objectContaining({ id, file }),
    ]);
    expect(humanAgent(instance).isUploadingFile).toBe(false);

    await typeText('Here it is');
    await act(async () => {
      getByTestId(PageObjectId.INPUT_SEND).click();
    });
    await waitFor(() =>
      expect(desk.desk.sendMessageToAgent).toHaveBeenCalledTimes(1)
    );
    expect(desk.desk.sendMessageToAgent.mock.calls[0][2]).toEqual({
      filesToUpload: [expect.objectContaining({ id, file })],
    });
    expect(humanAgent(instance).isUploadingFile).toBe(true);

    await act(() => desk.callback().setFileUploadStatus(id));
    expect(humanAgent(instance).isUploadingFile).toBe(false);
  });

  it.each<
    [string, (instance: ChatInstance, desk: FakeDesk) => Promise<unknown>]
  >([
    [
      'the host ends the chat',
      (instance) => instance.serviceDesk.endConversation(),
    ],
    ['the agent ends the chat', (_, desk) => desk.callback().agentEndedChat()],
    [
      'the conversation restarts',
      (instance) => instance.messaging.restartConversation(),
    ],
    [
      'the desk reports a connecting error',
      (_, desk) =>
        desk.callback().setErrorStatus({ type: ErrorType.CONNECTING }),
    ],
  ])(
    'turns false when %s during an upload, and stays false when one of the files then finishes',
    async (_case, end) => {
      const desk = fakeDesk();
      const { instance } = await openAndJoin(desk);
      await act(async () => {
        desk.callback().updateCapabilities({
          allowFileUploads: true,
          allowMultipleFileUploads: true,
        });
      });
      let id: string;
      await act(async () => {
        ({ id } = await instance.messaging.addFile(new File(['x'], 'one.txt')));
        await instance.messaging.addFile(new File(['y'], 'two.txt'));
      });
      await typeText('Here they are');
      await act(async () => {
        getByTestId(PageObjectId.INPUT_SEND).click();
      });
      await waitFor(() =>
        expect(humanAgent(instance).isUploadingFile).toBe(true)
      );

      await act(() => end(instance, desk));
      expect(humanAgent(instance).isUploadingFile).toBe(false);
      await act(() => desk.callback().setFileUploadStatus(id));
      expect(humanAgent(instance).isUploadingFile).toBe(false);
    }
  );
});

// @covers state.humanAgent state.humanAgent.isReconnecting config.serviceDeskFactory
describe('state.humanAgent.isReconnecting', () => {
  contractSetup();

  it('is true while the desk reconnects a saved agent chat, until it answers', async () => {
    const first = fakeDesk();
    const backend = fakeBackend({ autoResolve: true });
    const props = (desk: FakeDesk) => ({
      serviceDeskFactory: desk.factory,
      serviceDesk: { skipConnectHumanAgentCard: true },
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const before = await contractChat(props(first));
    await act(() => before.instance.serviceDesk.startConversation());
    await act(() => first.callback().agentJoined(DANA));
    before.unmount();

    // Mount again, as a page reload would, with a reconnect the test answers.
    const answer = deferred<boolean>();
    const reconnect = vi.fn(() => answer.promise);
    const second = fakeDesk({ reconnect });
    const { instance } = await contractChat(props(second));
    expect(humanAgent(instance).isReconnecting).toBe(false);
    await act(() => instance.messaging.send('again'));
    await waitFor(() => expect(reconnect).toHaveBeenCalledTimes(1));
    expect(humanAgent(instance).isReconnecting).toBe(true);

    await act(async () => {
      answer.resolve(true);
      await answer.promise;
    });
    await waitFor(() =>
      expect(humanAgent(instance).isReconnecting).toBe(false)
    );
    expect(humanAgent(instance).isConnected).toBe(true);
  });
});

// @covers state.humanAgent state.humanAgent.isScreenSharing instance.serviceDesk.stopScreenShare
// @covers config.serviceDesk config.serviceDesk.onScreenShareRequest export.aiChatEntry.ScreenShareState
describe('screen sharing in the prebuilt chat', () => {
  contractSetup();

  it('asks with its own modal, never calling an onScreenShareRequest a host passes, and shares on accept', async () => {
    const desk = sharingDesk();
    const hook = vi.fn(async () => ScreenShareState.DECLINED);
    const { instance } = await openAndJoin(desk, {
      // The prebuilt config's type has no hook; a plain JavaScript host can still pass one.
      serviceDesk: { onScreenShareRequest: hook } as ServiceDeskPublicConfig,
    });
    expect(humanAgent(instance).isScreenSharing).toBe(false);

    let request: Promise<ScreenShareState>;
    await act(async () => {
      request = desk.callback().screenShareRequest();
    });
    await waitFor(() => byRole('button', STRINGS.agent_sharingAcceptButton));
    await click(byRole('button', STRINGS.agent_sharingAcceptButton));

    await expect(request).resolves.toBe(ScreenShareState.ACCEPTED);
    expect(hook).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(humanAgent(instance).isScreenSharing).toBe(true)
    );
  });

  it('stopScreenShare tells the desk and ends the share, and does nothing with no share running', async () => {
    const desk = sharingDesk();
    const { instance } = await openAndJoin(desk);
    await act(async () => {
      await instance.serviceDesk.stopScreenShare();
    });
    expect(desk.screenShareStop).not.toHaveBeenCalled();

    let request: Promise<ScreenShareState>;
    await act(async () => {
      request = desk.callback().screenShareRequest();
    });
    await waitFor(() => byRole('button', STRINGS.agent_sharingAcceptButton));
    await click(byRole('button', STRINGS.agent_sharingAcceptButton));
    await act(() => request);
    await waitFor(() =>
      expect(humanAgent(instance).isScreenSharing).toBe(true)
    );

    await act(() => instance.serviceDesk.stopScreenShare());

    expect(desk.screenShareStop).toHaveBeenCalledTimes(1);
    expect(humanAgent(instance).isScreenSharing).toBe(false);
  });
});
