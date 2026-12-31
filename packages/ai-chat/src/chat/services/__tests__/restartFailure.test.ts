/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { BusEventType, ViewType } from '../../../aiChatEntry';
import { MessageCoordinator } from '../../../sdk/services/messaging/MessageCoordinator';
import {
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
  DANA,
  fakeDesk,
  pause,
} from '../../__tests__/helpers/contract';

const RESTART = 'Restart from the button';

describe('a restart that fails inside the chat, after its handlers accept', () => {
  contractSetup();

  const failure = new Error('The conversation reset failed');

  /** Opens a chat whose next conversation reset throws. */
  async function chatWithFailingReset() {
    const { instance } = await contractChat({
      strings: { buttons_restart: RESTART },
      header: { showRestartButton: true },
      messaging: { skipWelcome: true },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    vi.spyOn(
      MessageCoordinator.prototype,
      'resetConversationStore'
    ).mockImplementationOnce(() => {
      throw failure;
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    // The spy may be an earlier test's, with its calls.
    consoleError.mockClear();
    return {
      instance,
      logs: () =>
        consoleError.mock.calls.filter((call) => call.includes(failure)),
    };
  }

  /** Clicks the restart button and expects no unhandled rejection. */
  async function clickRestart() {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      await click(byRole('button', RESTART));
      await pause();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is logged once, with nothing unhandled, when the restart button started it', async () => {
    const { logs } = await chatWithFailingReset();
    await clickRestart();
    expect(logs()).toHaveLength(1);
  });

  it('is logged once from the button when a human_agent:pre:endChat handler throws as the restart ends the agent chat', async () => {
    const desk = fakeDesk();
    const { instance } = await contractChat({
      strings: { buttons_restart: RESTART },
      header: { showRestartButton: true },
      messaging: { skipWelcome: true },
      serviceDeskFactory: desk.factory,
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    await act(async () => {
      await instance.serviceDesk.startConversation();
      await desk.callback().agentJoined(DANA);
    });
    const error = new Error('human_agent:pre:endChat handler failed');
    instance.on({
      type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      handler: () => {
        throw error;
      },
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    await clickRestart();
    expect(
      consoleError.mock.calls.filter((call) => call.includes(error))
    ).toHaveLength(1);
  });

  it('only rejects, with no log, when the host called restartConversation', async () => {
    const { instance, logs } = await chatWithFailingReset();
    await act(async () => {
      await expect(instance.messaging.restartConversation()).rejects.toBe(
        failure
      );
    });
    expect(logs()).toHaveLength(0);
  });
});
