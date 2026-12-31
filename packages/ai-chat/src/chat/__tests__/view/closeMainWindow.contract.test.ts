/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';

import {
  BusEventType,
  BusEventViewChange,
  PageObjectId,
  ViewChangeReason,
  ViewType,
} from '../../../aiChatEntry.js';
import {
  changeView,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  getByTestId,
  recordEvents,
} from '../helpers/contract/index.js';

const VIEW_EVENTS = [BusEventType.VIEW_PRE_CHANGE, BusEventType.VIEW_CHANGE];

// @covers state.viewState state.viewState.mainWindow
// @covers event.view:pre:change event.view:change
describe('closing the main window', () => {
  contractSetup();

  // MAIN-NOTES M26 (2.0.0): the emitted literal differs from the enum value.
  it('closes from the header close button, with the snake_case reason', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const events = recordEvents(instance, VIEW_EVENTS);
    await click(getByTestId(PageObjectId.CLOSE_CHAT));
    await waitFor(() =>
      expect(instance.getState().viewState).toEqual({ mainWindow: false })
    );
    expect(events.types()).toEqual([
      BusEventType.VIEW_PRE_CHANGE,
      BusEventType.VIEW_CHANGE,
    ]);
    for (const event of events.events as BusEventViewChange[]) {
      expect(ViewChangeReason.MAIN_WINDOW_MINIMIZED).toBe(
        'mainWindowMinimized'
      );
      expect(event.reason).toBe('main_window_minimized');
      expect(event.oldViewState).toEqual({ mainWindow: true });
    }
  });

  it('closes with changeView({ mainWindow: false }), and opens again', async () => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    await waitFor(() =>
      expect(instance.getState().viewState.mainWindow).toBe(true)
    );
    const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
    await changeView(instance, { mainWindow: false });
    expect(instance.getState().viewState).toEqual({ mainWindow: false });
    const [closed] = events.events as BusEventViewChange[];
    expect(closed.oldViewState).toEqual({ mainWindow: true });
    expect(closed.newViewState).toEqual({ mainWindow: false });
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.getState().viewState).toEqual({ mainWindow: true });
    expect(events.events).toHaveLength(2);
  });

  it('has one closed value, so closing a closed chat fires nothing', async () => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    await click(getByTestId(PageObjectId.CLOSE_CHAT));
    await waitFor(() =>
      expect(instance.getState().viewState).toEqual({ mainWindow: false })
    );
    const events = recordEvents(instance, VIEW_EVENTS);
    await changeView(instance, { mainWindow: false });
    expect(events.types()).toEqual([]);
  });
});
