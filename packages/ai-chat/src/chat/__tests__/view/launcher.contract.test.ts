/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { MockInstance } from 'vitest';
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
  showUnread,
} from '../helpers/contract/index.js';

const VIEW_EVENTS = [BusEventType.VIEW_PRE_CHANGE, BusEventType.VIEW_CHANGE];

// @covers state.viewState.launcher state.viewState.mainWindow
// @covers event.view:pre:change event.view:change
describe('launcher', () => {
  contractSetup();

  // MAIN-NOTES M26 (2.0.0): the emitted literal differs from the enum value.
  it('comes back from the header close button, with the snake_case reason', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const events = recordEvents(instance, VIEW_EVENTS);
    await click(getByTestId(PageObjectId.CLOSE_CHAT));
    await waitFor(() =>
      expect(instance.getState().viewState).toEqual({
        launcher: true,
        mainWindow: false,
      })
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
      expect(event.oldViewState).toEqual({ launcher: false, mainWindow: true });
    }
  });

  it.each([
    ['ViewType.LAUNCHER', ViewType.LAUNCHER],
    ['{ mainWindow: false }', { mainWindow: false }],
  ] as const)(
    'closes the main window with changeView(%s), and opens it again',
    async (_title, close) => {
      const { instance } = await contractChat({
        openChatByDefault: true,
        messaging: { skipWelcome: true },
      });
      await waitFor(() =>
        expect(instance.getState().viewState.mainWindow).toBe(true)
      );
      const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
      await changeView(instance, close);
      expect(instance.getState().viewState.mainWindow).toBe(false);
      const [closed] = events.events as BusEventViewChange[];
      expect(closed.oldViewState.mainWindow).toBe(true);
      expect(closed.newViewState.mainWindow).toBe(false);
      await changeView(instance, ViewType.MAIN_WINDOW);
      expect(instance.getState().viewState.mainWindow).toBe(true);
      expect(events.events).toHaveLength(2);
    }
  );
});

// @covers state.showUnreadIndicator
// @covers instance.updateAssistantUnreadIndicatorVisibility
describe('unread indicator', () => {
  contractSetup();

  let consoleWarn: MockInstance;
  beforeEach(() => {
    // The deprecated method logs a warning on every call.
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    consoleWarn.mockRestore();
  });

  async function mount() {
    return contractChat({
      messaging: { skipWelcome: true },
    });
  }

  it('is false by default', async () => {
    const { instance } = await mount();
    expect(instance.getState().showUnreadIndicator).toBe(false);
  });

  it('follows updateAssistantUnreadIndicatorVisibility', async () => {
    const { instance } = await mount();
    await showUnread(instance);
    expect(instance.getState().showUnreadIndicator).toBe(true);
    await showUnread(instance, false);
    expect(instance.getState().showUnreadIndicator).toBe(false);
  });

  it('warns that updateAssistantUnreadIndicatorVisibility is deprecated, naming show-unread-indicator', async () => {
    const { instance } = await mount();
    await showUnread(instance);
    const warnings = consoleWarn.mock.calls.map(([text]) => String(text));
    const deprecation = warnings.filter((text) =>
      text.includes('updateAssistantUnreadIndicatorVisibility is deprecated')
    );
    expect(deprecation).toHaveLength(1);
    expect(deprecation[0]).toContain('show-unread-indicator');
    expect(deprecation[0]).not.toContain('launcher.showUnreadIndicator');
  });

  it('clears when the main window opens', async () => {
    const { instance } = await mount();
    await showUnread(instance);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.getState().showUnreadIndicator).toBe(false);
  });

  it('stays set when set while the main window is open, through closing it', async () => {
    const { instance } = await mount();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await showUnread(instance);
    expect(instance.getState().showUnreadIndicator).toBe(true);
    await changeView(instance, ViewType.LAUNCHER);
    expect(instance.getState().showUnreadIndicator).toBe(true);
  });
});
