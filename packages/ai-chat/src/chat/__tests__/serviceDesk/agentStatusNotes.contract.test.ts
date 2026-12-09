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
  HumanAgentMessageType,
  PageObjectId,
  ServiceDesk,
} from '../../../aiChatEntry';
import {
  click,
  contractChat,
  contractElement,
  contractSetup,
  fakeDesk,
  getByTestId,
  pause,
  recordEvents,
  typeText,
} from '../helpers/contract';
import {
  AGENT_NOTE_SCENARIOS,
  NOTE_AGENT,
  NOTE_DESK_TEXT,
  NOTE_STRINGS,
  SAVED_REPLY,
  noteMarks,
  savedHistory,
} from '../../../sdk/__tests__/helpers/publicContract';

/** A desk that can reconnect, with the row's own methods. */
const noteDesk = (overrides: Partial<ServiceDesk> = {}) =>
  fakeDesk({ reconnect: () => Promise.resolve(true), ...overrides });

// @covers config.serviceDeskFactory config.serviceDesk.agentJoinTimeoutSeconds
// @covers event.human_agent:pre:receive event.human_agent:receive
describe('prebuilt human-agent status notes', () => {
  contractSetup();

  it.each(AGENT_NOTE_SCENARIOS.map((row) => [row.note, row] as const))(
    '%s: adds its note in the configured words',
    async (_note, row) => {
      const desk = noteDesk(row.desk);
      const { instance } = await contractChat({
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        serviceDeskFactory: desk.factory,
        strings: NOTE_STRINGS,
        ...(row.agentJoinTimeoutSeconds && {
          serviceDesk: { agentJoinTimeoutSeconds: row.agentJoinTimeoutSeconds },
        }),
      });
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await act(() => row.drive(instance, desk.callback));
        await waitFor(
          () =>
            expect(noteMarks(instance.getState().messages)).toEqual(
              row.prebuilt
            ),
          { timeout: (row.settleMs ?? 0) + 1000 }
        );
      } finally {
        error.mockRestore();
      }
    }
  );

  it('adds the end notes when a saved agent chat fails to reconnect', async () => {
    const first = noteDesk();
    const { instance, unmount } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      serviceDeskFactory: first.factory,
    });
    await act(async () => {
      await instance.serviceDesk.startConversation();
      await first.callback().agentJoined(NOTE_AGENT);
    });
    unmount();

    const restored = noteDesk({ reconnect: () => Promise.resolve(false) });
    const { instance: next } = await contractChat({
      openChatByDefault: true,
      serviceDeskFactory: restored.factory,
      strings: NOTE_STRINGS,
      messaging: {
        skipWelcome: true,
        // Returned history is what lets the chat add its end notes.
        customLoadHistory: savedHistory,
      },
    });
    await waitFor(() =>
      expect(noteMarks(next.getState().messages)).toEqual([
        `text: ${SAVED_REPLY}`,
        HumanAgentMessageType.CHAT_WAS_ENDED,
        `text: ${NOTE_STRINGS.agent_assistantReturned}`,
      ])
    );
  });

  // Not a table row: only the prebuilt input sends a file to the agent, so an
  // SDK chat can't run it.
  // @covers instance.messaging.addFile
  it('adds the desk error for a sent file the desk marks failed', async () => {
    const desk = noteDesk();
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      serviceDeskFactory: desk.factory,
    });
    await act(async () => {
      await instance.serviceDesk.startConversation();
      await desk.callback().agentJoined(NOTE_AGENT);
      desk.callback().updateCapabilities({ allowFileUploads: true });
    });
    const { id } = await act(() =>
      instance.messaging.addFile(new File(['x'], 'note.pdf'))
    );
    await typeText('with a file');
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() =>
      expect(
        desk.desk.sendMessageToAgent.mock.calls[0][2].filesToUpload
      ).toEqual([expect.objectContaining({ id })])
    );

    await act(() =>
      desk.callback().setFileUploadStatus(id, true, NOTE_DESK_TEXT)
    );
    await waitFor(() =>
      expect(noteMarks(instance.getState().messages)).toEqual([
        HumanAgentMessageType.HUMAN_AGENT_JOINED,
        `inline_error: ${NOTE_DESK_TEXT}`,
      ])
    );
  });

  // @covers config.lifecycle.reuseInstance
  it('adds a note that arrives while a reused chat has no view, and the next mount shows it', async () => {
    const desk = noteDesk();
    const properties = {
      namespace: 'contract-status-note-reuse',
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      serviceDeskFactory: desk.factory,
      lifecycle: { reuseInstance: true, releaseGraceMs: 10_000 },
    };
    const first = await contractElement('cds-aichat-container', {
      properties,
    });
    await act(() => first.instance.serviceDesk.startConversation());
    await act(async () => first.remove());
    await pause();

    const events = recordEvents(first.instance, [
      BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      BusEventType.HUMAN_AGENT_RECEIVE,
    ]);
    await act(() => desk.callback().agentJoined(NOTE_AGENT));
    expect(events.types()).toEqual([
      BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      BusEventType.HUMAN_AGENT_RECEIVE,
    ]);
    expect(noteMarks(first.instance.getState().messages)).toEqual([
      HumanAgentMessageType.HUMAN_AGENT_JOINED,
    ]);

    const second = await contractElement('cds-aichat-container', {
      properties,
    });
    expect(noteMarks(second.instance.getState().messages)).toEqual([
      HumanAgentMessageType.HUMAN_AGENT_JOINED,
    ]);
  });
});
