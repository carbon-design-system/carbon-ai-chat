/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { refireSlotlessResponses } from '../chatBoot';
import type { ServiceManager } from '../../../sdk/services/ServiceManager';
import { MessageState } from '../../../types/config/MessagingConfig';
import { MessageResponseTypes } from '../../../types/messaging/Messages';

/**
 * A service manager with only what the refire reads: the attached view, two
 * stored messages with one user-defined item each, and a coordinator that
 * records each item it fires. `onFire` runs inside the fire, so a test can
 * release the mount between messages.
 */
function fakeServiceManager(onFire: (itemID: string) => void = () => {}) {
  const view = { current: {} as object | undefined };
  const fired: string[] = [];
  const item = (messageID: string) => ({
    fullMessageID: messageID,
    ui_state: { id: `${messageID}-item` },
    item: { response_type: MessageResponseTypes.USER_DEFINED },
  });
  const state = {
    allMessagesByID: {
      'missed-1': { id: 'missed-1' },
      'missed-2': { id: 'missed-2' },
    },
    allMessageItemsByID: {
      'missed-1-item': item('missed-1'),
      'missed-2-item': item('missed-2'),
    },
  };
  const serviceManager = {
    view,
    store: { getState: () => state },
    userDefinedElementRegistry: { has: () => true },
    messageCoordinator: {
      handleUserDefinedResponseItems: async (local: {
        ui_state: { id: string };
      }) => {
        fired.push(local.ui_state.id);
        onFire(local.ui_state.id);
      },
      forgetUnnamedReasoning: () => false,
      notifyMountedReasoning: () => {},
    },
  } as unknown as ServiceManager;
  return { serviceManager, view, fired };
}

const missedTwo = () =>
  new Map<string, MessageState | undefined>([
    ['missed-1', MessageState.COMPLETE],
    ['missed-2', MessageState.COMPLETE],
  ]);

describe('refireSlotlessResponses', () => {
  it('fires every missed message while the same view stays attached', async () => {
    const { serviceManager, fired } = fakeServiceManager();
    const missed = missedTwo();

    await refireSlotlessResponses(serviceManager, missed);

    expect(fired).toEqual(['missed-1-item', 'missed-2-item']);
    expect([...missed.keys()]).toEqual([]);
  });

  it('stops when the view changes, and leaves the rest for the next mount', async () => {
    const { serviceManager, view, fired } = fakeServiceManager((itemID) => {
      if (itemID === 'missed-1-item') {
        view.current = undefined;
      }
    });
    const missed = missedTwo();

    await refireSlotlessResponses(serviceManager, missed);

    expect(fired).toEqual(['missed-1-item']);
    expect([...missed.keys()]).toEqual(['missed-2']);
  });

  it('stops when another view replaces this one part way', async () => {
    const { serviceManager, view, fired } = fakeServiceManager((itemID) => {
      if (itemID === 'missed-1-item') {
        view.current = {};
      }
    });
    const missed = missedTwo();

    await refireSlotlessResponses(serviceManager, missed);

    expect(fired).toEqual(['missed-1-item']);
    expect([...missed.keys()]).toEqual(['missed-2']);
  });

  it('fires nothing when no view is attached before it starts', async () => {
    const { serviceManager, view, fired } = fakeServiceManager();
    view.current = undefined;
    const missed = missedTwo();

    await refireSlotlessResponses(serviceManager, missed);

    expect(fired).toEqual([]);
    expect([...missed.keys()]).toEqual(['missed-1', 'missed-2']);
  });
});
