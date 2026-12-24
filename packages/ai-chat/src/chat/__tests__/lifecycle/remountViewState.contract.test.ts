// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need.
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
  PageObjectId,
  ScreenShareState,
  type PublicConfig,
  type ServiceDesk,
  type ServiceDeskCallback,
} from '../../../aiChatEntry';
import {
  DANA,
  byRole,
  byTestId,
  click,
  contractElement,
  contractSetup,
  pause,
} from '../helpers/contract';

const TITLE = 'Share this screen with the support agent?';
const ACCEPT = 'Allow this screen share';

function integration() {
  let callback: ServiceDeskCallback;
  const factory: NonNullable<PublicConfig['serviceDeskFactory']> = async (
    parameters
  ) => {
    callback = parameters.callback;
    const desk: ServiceDesk = {
      getName: () => 'Remounted screen-share desk',
      startChat: async () => undefined,
      endChat: async () => undefined,
      sendMessageToAgent: async () => undefined,
    };
    return desk;
  };
  return {
    factory,
    get callback() {
      return callback;
    },
  };
}

/** A reused chat: removing it and adding it back within the grace window keeps the chat. */
function reusedChat(namespace: string, properties: Partial<PublicConfig> = {}) {
  return contractElement('cds-aichat-container', {
    properties: {
      namespace,
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
      strings: {
        agent_sharingRequestTitle: TITLE,
        agent_sharingAcceptButton: ACCEPT,
      },
      ...properties,
    },
  });
}

// @covers instance.updateInputFieldVisibility config.lifecycle.reuseInstance
// @covers config.serviceDeskFactory
describe('a reuse remount', () => {
  contractSetup();

  it('keeps a waiting screen-share request, and answering it resolves the desk’s request', async () => {
    const desk = integration();
    const first = await reusedChat('contract-remount-share', {
      serviceDeskFactory: desk.factory,
    });
    await act(() => first.instance.serviceDesk.startConversation());
    await act(() => desk.callback.agentJoined(DANA));
    let request: Promise<ScreenShareState>;
    await act(async () => {
      request = desk.callback.screenShareRequest();
    });
    await waitFor(() => byRole('dialog', TITLE));

    await act(async () => first.remove());
    await pause();
    const second = await reusedChat('contract-remount-share', {
      serviceDeskFactory: desk.factory,
    });
    try {
      await waitFor(() => byRole('dialog', TITLE));
      await click(byRole('button', ACCEPT));
      await expect(request).resolves.toBe(ScreenShareState.ACCEPTED);
      expect(second.instance.state.get().humanAgent.isScreenSharing).toBe(true);
    } finally {
      await act(() => desk.callback.screenShareEnded());
      await act(() => second.instance.serviceDesk.endConversation());
      await act(async () => second.remove());
    }
  });

  it('keeps the input hidden after updateInputFieldVisibility(false)', async () => {
    const first = await reusedChat('contract-remount-input');
    await waitFor(() => expect(byTestId(PageObjectId.INPUT)).not.toBeNull());
    await act(async () => first.instance.updateInputFieldVisibility(false));
    await waitFor(() => expect(byTestId(PageObjectId.INPUT)).toBeNull());

    await act(async () => first.remove());
    await pause();
    const second = await reusedChat('contract-remount-input');
    try {
      // The main panel renders with the input, so its arrival shows the input
      // is hidden rather than not drawn yet.
      await waitFor(() =>
        expect(byTestId(PageObjectId.MAIN_PANEL)).not.toBeNull()
      );
      expect(byTestId(PageObjectId.INPUT)).toBeNull();
      await act(async () => second.instance.updateInputFieldVisibility(true));
      await waitFor(() => expect(byTestId(PageObjectId.INPUT)).not.toBeNull());
    } finally {
      await act(async () => second.remove());
    }
  });
});
