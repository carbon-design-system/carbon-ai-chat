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
  acceptDisclaimer,
  contractChat,
  contractSetup,
  fakeBackend,
} from '../helpers/contract';

// @covers instance.messaging.restartConversation state.disclaimersAccepted
// @covers config.disclaimer.isOn
describe('a restart after the user accepts the disclaimer', () => {
  contractSetup();

  it('keeps the acceptance, so the new conversation loads without asking again', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      disclaimer: { isOn: true, disclaimerHTML: '<p>Terms of use</p>' },
      messaging: { customSendMessage: backend.customSendMessage },
    });
    expect(backend.requests).toHaveLength(0);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(backend.requests).toHaveLength(1));

    await act(() => instance.messaging.restartConversation());

    expect(
      instance.getState().disclaimersAccepted[window.location.hostname]
    ).toBe(true);
    await waitFor(() => expect(backend.requests).toHaveLength(2));
  });
});
