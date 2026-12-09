/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';
import { MessageResponseTypes } from '../../../types/messaging/Messages';
import actions from '../../../sdk/store/actions';
import {
  createBaseConfig,
  bootChat,
  shutdownBootedChats,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat';

describe('activeResponseId public state', () => {
  beforeEach(() => {
    setupBeforeEach();
  });

  afterEach(async () => {
    await shutdownBootedChats();
    setupAfterEach();
  });

  it('leaves the active response unset after history loads, and clears it on restart', async () => {
    const { instance, store, serviceManager } =
      await bootChat(createBaseConfig());

    await instance.messaging.insertHistory([
      {
        message: {
          id: 'hist-1',
          output: {
            generic: [
              { response_type: MessageResponseTypes.TEXT, text: 'one' },
            ],
          },
        } as any,
        time: new Date(Date.now() - 2).toISOString(),
      },
      {
        message: {
          id: 'hist-2',
          output: {
            generic: [
              { response_type: MessageResponseTypes.TEXT, text: 'two' },
            ],
          },
        } as any,
        time: new Date(Date.now() - 1).toISOString(),
      },
    ]);

    await waitFor(() =>
      expect(instance.state.get().messages.map(({ id }) => id)).toEqual([
        'hist-1',
        'hist-2',
      ])
    );
    expect(instance.state.get().activeResponseId).toBeNull();

    // A turn in flight names a response with no owner, so restart has one to clear.
    serviceManager.messageCoordinator.requestStarted('request-1');
    serviceManager.messageCoordinator.nameActiveResponse('hist-2');
    expect(instance.state.get().activeResponseId).toBe('hist-2');

    store.dispatch(actions.restartConversation());
    expect(instance.state.get().activeResponseId).toBeNull();
  });
});
