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
  OnErrorType,
  type BusEventPreSend,
  type OnErrorData,
} from '../../../aiChatEntry';
import {
  SEND_ERROR_MESSAGE,
  contractChat,
  contractSetup,
  countChatReady,
  fakeBackend,
} from '../helpers/contract';

describe('public send failure attribution', () => {
  contractSetup();

  it('reports one send error for a welcome request a pre:send handler renames, linked to the renamed request', async () => {
    const ready = countChatReady();
    const backend = fakeBackend();
    const errors: OnErrorData[] = [];
    let originalID: string;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mount = await contractChat({
      openChatByDefault: true,
      onError: (error): void => {
        errors.push(error);
      },
      messaging: { customSendMessage: backend.customSendMessage },
      onBeforeRender: (instance) => {
        ready.onBeforeRender(instance);
        instance.on({
          type: BusEventType.PRE_SEND,
          handler: (event: BusEventPreSend) => {
            originalID = event.data.id;
            event.data.id = 'renamed-welcome';
          },
        });
      },
    });
    try {
      const sent = await backend.next();
      expect(sent.request.history?.is_welcome_request).toBe(true);
      expect(sent.request.id).toBe('renamed-welcome');
      expect(originalID).not.toBe('renamed-welcome');
      await act(async () => {
        sent.reject('welcome failed');
      });
      // chat:ready fires after loading settles, so a second error from loading would show by now.
      await waitFor(() => expect(ready.count()).toBe(1));
      expect(errors).toEqual([
        {
          errorType: OnErrorType.MESSAGE_COMMUNICATION,
          message: SEND_ERROR_MESSAGE,
          otherData: 'welcome failed',
          messageID: 'renamed-welcome',
        },
      ]);
      expect(mount.instance.state.get().error).toEqual(errors[0]);
      expect(mount.instance.state.get().status).toBe('error');
      expect(backend.requests).toHaveLength(1);
    } finally {
      log.mockRestore();
      await act(async () => mount.unmount());
    }
  });
});
