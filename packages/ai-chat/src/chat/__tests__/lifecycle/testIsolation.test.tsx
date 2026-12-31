/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Every chat keeps its namespace through a grace window after its mount goes
 * away, so a chat one test leaves behind could be adopted by the next test's
 * mount, or collide with it. The test setup shuts every chat down between
 * tests. These cases fail without it, so keep them in this order.
 */

import { act } from '@testing-library/react';

import { bootChat, shutdownBootedChats } from '../helpers/boot';
import { contractChat, contractSetup, textResponse } from '../helpers/contract';

describe('a chat left by one test', () => {
  contractSetup();

  it('mounts a chat with no namespace and adds a message', async () => {
    const { instance, unmount } = await contractChat({
      messaging: { skipWelcome: true },
    });
    await act(() =>
      instance.messaging.addMessage(textResponse('Left behind', 'left'))
    );
    expect(instance.state.get().messages.map(({ id }) => id)).toEqual(['left']);
    unmount();
  });

  it('is gone when the next test mounts on the same namespace', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    expect(instance.state.get().messages).toEqual([]);
  });
});

describe('a chat booted without a view by one test', () => {
  afterEach(shutdownBootedChats);

  it('boots on no namespace', async () => {
    await expect(bootChat({})).resolves.toBeDefined();
  });

  it('frees the namespace for the next test', async () => {
    await expect(bootChat({})).resolves.toBeDefined();
  });
});
