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
  BusEventViewChange,
  BusEventViewPreChange,
  ChatInstance,
  MessageSendSource,
  PageObjectId,
  ViewChangeReason,
  ViewState,
  ViewType,
} from '../../../aiChatEntry';
import {
  EventRecorder,
  allByRole,
  byRole,
  changeView,
  contractChat,
  contractSetup,
  deferred,
  fakeBackend,
  getByTestId,
  isShownWithin,
  pause,
  recordEvents,
} from '../helpers/contract';

const VIEW_EVENTS = [BusEventType.VIEW_PRE_CHANGE, BusEventType.VIEW_CHANGE];

const LAUNCHER_ONLY: ViewState = { launcher: true, mainWindow: false };
const MAIN_WINDOW_ONLY: ViewState = { launcher: false, mainWindow: true };
const ALL_CLOSED: ViewState = { launcher: false, mainWindow: false };
const BOTH_OPEN: ViewState = { launcher: true, mainWindow: true };

/** Waits for a later turn of the event loop, outside React's `act`. */
function laterTurn(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Mounts a chat with the launcher showing and no welcome request. */
async function mount(): Promise<ChatInstance> {
  const { instance } = await contractChat({
    messaging: { skipWelcome: true, customSendMessage: () => undefined },
  });
  return instance;
}

// @covers instance.changeView state.viewState state.viewState.launcher
// @covers state.viewState.mainWindow export.aiChatEntry.ViewType
describe('changeView', () => {
  contractSetup();

  it('starts with only the launcher showing', async () => {
    const instance = await mount();
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
  });

  it('shows only the main window for ViewType.MAIN_WINDOW', async () => {
    const instance = await mount();
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('shows only the launcher for ViewType.LAUNCHER', async () => {
    const instance = await mount();
    await changeView(instance, BOTH_OPEN);
    await changeView(instance, ViewType.LAUNCHER);
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
  });

  it('sets both views from a full ViewState', async () => {
    const instance = await mount();
    await changeView(instance, BOTH_OPEN);
    expect(instance.state.get().viewState).toEqual(BOTH_OPEN);
    await changeView(instance, ALL_CLOSED);
    expect(instance.state.get().viewState).toEqual(ALL_CLOSED);
  });

  it('changes only the views a partial ViewState names', async () => {
    const instance = await mount();
    await changeView(instance, { mainWindow: true });
    expect(instance.state.get().viewState).toEqual(BOTH_OPEN);
  });

  it('ignores an unknown view name or key: no change, no events, and resolves', async () => {
    const instance = await mount();
    const events = recordEvents(instance, VIEW_EVENTS);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      await expect(
        instance.changeView('sidebar' as ViewType)
      ).resolves.toBeUndefined();
      await expect(
        instance.changeView({
          mainWindow: true,
          sidebar: true,
        } as unknown as ViewState)
      ).resolves.toBeUndefined();
    } finally {
      consoleError.mockRestore();
    }
    expect(events.types()).toEqual([]);
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
  });
});

// @covers event.view:pre:change event.view:change instance.changeView
// @covers state.viewState export.aiChatEntry.ViewChangeReason
describe('view change events', () => {
  contractSetup();

  it('fires view:pre:change, then view:change, with CALLED_CHANGE_VIEW and both states', async () => {
    const instance = await mount();
    const events = recordEvents(instance, VIEW_EVENTS);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(events.types()).toEqual([
      BusEventType.VIEW_PRE_CHANGE,
      BusEventType.VIEW_CHANGE,
    ]);
    const [pre] = events.of<BusEventViewPreChange>(
      BusEventType.VIEW_PRE_CHANGE
    );
    const [change] = events.of<BusEventViewChange>(BusEventType.VIEW_CHANGE);
    for (const event of [pre, change]) {
      expect(event.reason).toBe(ViewChangeReason.CALLED_CHANGE_VIEW);
      expect(event.oldViewState).toEqual(LAUNCHER_ONLY);
      expect(event.newViewState).toEqual(MAIN_WINDOW_ONLY);
      // The deprecated cancelViewChange flag is gone from both payloads.
      expect(event).not.toHaveProperty('cancelViewChange');
    }
  });

  it('fires nothing when the view is already as asked', async () => {
    const instance = await mount();
    const events = recordEvents(instance, VIEW_EVENTS);
    await changeView(instance, ViewType.LAUNCHER);
    await changeView(instance, LAUNCHER_ONLY);
    expect(events.types()).toEqual([]);
  });

  it('shows the old view in state.get during view:pre:change and the new one during view:change', async () => {
    const instance = await mount();
    const seen: string[] = [];
    instance.on([
      {
        type: BusEventType.VIEW_PRE_CHANGE,
        handler: () =>
          seen.push(`pre: ${JSON.stringify(instance.state.get().viewState)}`),
      },
      {
        type: BusEventType.VIEW_CHANGE,
        handler: () =>
          seen.push(
            `change: ${JSON.stringify(instance.state.get().viewState)}`
          ),
      },
    ]);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(seen).toEqual([
      `pre: ${JSON.stringify(LAUNCHER_ONLY)}`,
      `change: ${JSON.stringify(MAIN_WINDOW_ONLY)}`,
    ]);
  });

  it('keeps the view when a view:pre:change handler cancels after an await, fires no view:change, and resolves', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      messaging: { customSendMessage: backend.customSendMessage },
    });
    instance.on({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: async (event: BusEventViewPreChange) => {
        await laterTurn();
        event.cancel = true;
      },
    });
    const events = recordEvents(instance, VIEW_EVENTS);
    await act(async () => {
      await expect(
        instance.changeView(ViewType.MAIN_WINDOW)
      ).resolves.toBeUndefined();
    });
    expect(events.types()).toEqual([BusEventType.VIEW_PRE_CHANGE]);
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
    // The main window never opened, so no welcome request went out.
    expect(backend.requests).toHaveLength(0);
  });

  it('keeps the new view when a view:change handler sets cancelViewChange', async () => {
    const instance = await mount();
    instance.once({
      type: BusEventType.VIEW_CHANGE,
      handler: (event: BusEventViewChange) => {
        // The 1.x flag that put the old view back. Nothing reads it now.
        (event as { cancelViewChange?: boolean }).cancelViewChange = true;
      },
    });
    const events = recordEvents(instance, VIEW_EVENTS);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(events.types()).toEqual([
      BusEventType.VIEW_PRE_CHANGE,
      BusEventType.VIEW_CHANGE,
    ]);
    // A short wait to show the view doesn't change back.
    await pause();
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('uses the view a view:pre:change handler writes into newViewState', async () => {
    const instance = await mount();
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: (event: BusEventViewPreChange) => {
        event.newViewState.launcher = true;
      },
    });
    const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.state.get().viewState).toEqual(BOTH_OPEN);
    const [change] = events.of<BusEventViewChange>(BusEventType.VIEW_CHANGE);
    expect(change.newViewState).toEqual(BOTH_OPEN);
  });

  it('uses the ViewState a view:pre:change handler replaces newViewState with', async () => {
    const instance = await mount();
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: (event: BusEventViewPreChange) => {
        event.newViewState = { ...ALL_CLOSED };
      },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.state.get().viewState).toEqual(ALL_CLOSED);
  });

  it('uses the view a view:pre:change handler edits after an await, and gives it a frozen oldViewState', async () => {
    const instance = await mount();
    let oldWriteFailed = false;
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: async (event: BusEventViewPreChange) => {
        try {
          event.oldViewState.mainWindow = true;
        } catch {
          oldWriteFailed = true;
        }
        await laterTurn();
        event.newViewState.launcher = true;
      },
    });
    const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(oldWriteFailed).toBe(true);
    expect(instance.state.get().viewState).toEqual(BOTH_OPEN);
    const [change] = events.of<BusEventViewChange>(BusEventType.VIEW_CHANGE);
    expect(change.oldViewState).toEqual(LAUNCHER_ONLY);
    expect(change.newViewState).toEqual(BOTH_OPEN);
  });

  it('ignores a ViewState a view:change handler replaces newViewState with', async () => {
    const instance = await mount();
    instance.once({
      type: BusEventType.VIEW_CHANGE,
      handler: (event: BusEventViewChange) => {
        event.newViewState = { ...BOTH_OPEN };
      },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    // A short wait to show the replacement never lands.
    await pause();
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('gives view:change handlers a newViewState they cannot write into', async () => {
    const instance = await mount();
    let writeFailed = false;
    instance.once({
      type: BusEventType.VIEW_CHANGE,
      handler: (event: BusEventViewChange) => {
        try {
          event.newViewState.launcher = true;
        } catch {
          writeFailed = true;
        }
      },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(writeFailed).toBe(true);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('waits for an async view:pre:change handler before changing the view', async () => {
    const instance = await mount();
    const events = recordEvents(instance, VIEW_EVENTS);
    const gate = deferred();
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: () => gate.promise,
    });
    let resolved = false;
    let call: Promise<void>;
    await act(async () => {
      call = instance.changeView(ViewType.MAIN_WINDOW).then(() => {
        resolved = true;
      });
    });
    // Gives the pending call time to move on, without settling the gate.
    await pause(20);
    expect(resolved).toBe(false);
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
    expect(events.types()).toEqual([BusEventType.VIEW_PRE_CHANGE]);
    gate.resolve();
    await act(async () => {
      await call;
    });
    expect(resolved).toBe(true);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it("doesn't wait for a view:change handler that never settles, on this change or the next", async () => {
    const instance = await mount();
    const seen: boolean[] = [];
    instance.on({
      type: BusEventType.VIEW_CHANGE,
      handler: (event: BusEventViewChange) => {
        seen.push(event.newViewState.mainWindow);
        return new Promise<void>(() => undefined);
      },
    });
    await act(async () => {
      await expect(
        instance.changeView(ViewType.MAIN_WINDOW)
      ).resolves.toBeUndefined();
    });
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
    await act(async () => {
      await expect(
        instance.changeView(ViewType.LAUNCHER)
      ).resolves.toBeUndefined();
    });
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
    expect(seen).toEqual([true, false]);
  });

  it('logs a view:change handler error, keeps the change, and still calls the next handler', async () => {
    const instance = await mount();
    const handlerErrors = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const error = new Error('view:change handler failed');
    instance.once({
      type: BusEventType.VIEW_CHANGE,
      handler: () => {
        throw error;
      },
    });
    const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
    await act(async () => {
      await expect(
        instance.changeView(ViewType.MAIN_WINDOW)
      ).resolves.toBeUndefined();
    });
    expect(handlerErrors).toHaveBeenCalledWith(
      expect.stringContaining(`"${BusEventType.VIEW_CHANGE}"`),
      error
    );
    expect(events.types()).toEqual([BusEventType.VIEW_CHANGE]);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('lets a view:change handler start the next view change', async () => {
    const instance = await mount();
    let next: Promise<void>;
    instance.once({
      type: BusEventType.VIEW_CHANGE,
      handler: (_event: BusEventViewChange, handed: ChatInstance) => {
        next = handed.changeView(ViewType.LAUNCHER);
      },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    await act(async () => {
      await expect(next).resolves.toBeUndefined();
    });
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
  });

  it('rejects a changeView made while another view change is running', async () => {
    const instance = await mount();
    const gate = deferred();
    let inner: Promise<void>;
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: () => {
        inner = instance.changeView(ALL_CLOSED);
        // Vitest fails a run on a rejection still unhandled when its tick
        // ends; the assertion below awaits this one later.
        inner.catch(() => {});
        return gate.promise;
      },
    });
    let outer: Promise<void>;
    await act(async () => {
      outer = instance.changeView(ViewType.MAIN_WINDOW);
    });
    await expect(inner).rejects.toThrow();
    gate.resolve();
    await act(async () => {
      await outer;
    });
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('rejects with the error a view:pre:change handler throws, leaves the view, and accepts the next call', async () => {
    const instance = await mount();
    const error = new Error('handler failed');
    // Recorded first: the throw skips the handlers added after it.
    const events = recordEvents(instance, VIEW_EVENTS);
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: () => {
        throw error;
      },
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    await act(async () => {
      await expect(instance.changeView(ViewType.MAIN_WINDOW)).rejects.toBe(
        error
      );
    });
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining(`"${BusEventType.VIEW_PRE_CHANGE}"`),
      error
    );
    expect(
      consoleError.mock.calls.filter((call) => call[1] === error)
    ).toHaveLength(1);
    consoleError.mockRestore();
    expect(events.types()).toEqual([BusEventType.VIEW_PRE_CHANGE]);
    expect(instance.state.get().viewState).toEqual(LAUNCHER_ONLY);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });
});

/** Mounts with view events recorded from the first moment a host can. */
async function mountRecording(
  props: Parameters<typeof contractChat>[0] = {}
): Promise<{ instance: ChatInstance; events: EventRecorder }> {
  let events: EventRecorder;
  const { instance } = await contractChat({
    ...props,
    onBeforeRender: (handed) => {
      events = recordEvents(handed, VIEW_EVENTS);
    },
  });
  return { instance, events };
}

// @covers event.view:pre:change event.view:change state.viewState
// @covers config.openChatByDefault export.aiChatEntry.ViewChangeReason
describe('the view at load', () => {
  contractSetup();

  it('fires WEB_CHAT_LOADED once each, from all closed to the launcher', async () => {
    const { events } = await mountRecording({
      messaging: { skipWelcome: true },
    });
    expect(events.types()).toEqual([
      BusEventType.VIEW_PRE_CHANGE,
      BusEventType.VIEW_CHANGE,
    ]);
    for (const event of events.events as BusEventViewChange[]) {
      expect(event.reason).toBe(ViewChangeReason.WEB_CHAT_LOADED);
      expect(event.oldViewState).toEqual(ALL_CLOSED);
      expect(event.newViewState).toEqual(LAUNCHER_ONLY);
    }
  });

  it('opens the main window instead when openChatByDefault is set', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance, events } = await mountRecording({
      openChatByDefault: true,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const [change] = events.of<BusEventViewChange>(BusEventType.VIEW_CHANGE);
    expect(change.reason).toBe(ViewChangeReason.WEB_CHAT_LOADED);
    expect(change.newViewState).toEqual(MAIN_WINDOW_ONLY);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('restores the open main window on a remount in the same session', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const first = await contractChat({
      messaging: { customSendMessage: backend.customSendMessage },
    });
    await changeView(first.instance, ViewType.MAIN_WINDOW);
    first.unmount();
    const { instance, events } = await mountRecording({
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const [change] = events.of<BusEventViewChange>(BusEventType.VIEW_CHANGE);
    expect(change.reason).toBe(ViewChangeReason.WEB_CHAT_LOADED);
    expect(change.oldViewState).toEqual(ALL_CLOSED);
    expect(change.newViewState).toEqual(MAIN_WINDOW_ONLY);
    expect(instance.state.get().viewState).toEqual(MAIN_WINDOW_ONLY);
  });

  it('stays all closed when a view:pre:change handler cancels the change at load', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      onBeforeRender: (handed) => {
        handed.once({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: (event: BusEventViewPreChange) => {
            event.cancel = true;
          },
        });
      },
    });
    expect(instance.state.get().viewState).toEqual(ALL_CLOSED);
  });

  it('renders, stays all closed, and logs the error when a view:pre:change handler throws at load', async () => {
    const error = new Error('handler failed at load');
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    let events: EventRecorder;
    // contractChat resolves only once the chat renders.
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      onBeforeRender: (handed) => {
        // Recorded first: the throw skips the handlers added after it.
        events = recordEvents(handed, VIEW_EVENTS);
        handed.once({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: () => {
            throw error;
          },
        });
      },
    });
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining(`"${BusEventType.VIEW_PRE_CHANGE}"`),
      error
    );
    consoleError.mockRestore();
    expect(events.types()).toEqual([BusEventType.VIEW_PRE_CHANGE]);
    expect(instance.state.get().viewState).toEqual(ALL_CLOSED);
  });

  it('starts the chat when a view:pre:change handler opens the main window at load', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      messaging: { customSendMessage: backend.customSendMessage },
      onBeforeRender: (handed) => {
        handed.once({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: (event: BusEventViewPreChange) => {
            event.newViewState.mainWindow = true;
          },
        });
      },
    });
    expect(instance.state.get().viewState).toEqual(BOTH_OPEN);
    const sent = await backend.next();
    expect(sent.options.busEventSend.source).toBe(
      MessageSendSource.WELCOME_REQUEST
    );
  });
});

// @covers export.aiChatEntry.PageObjectId config.strings state.status
describe('the loading panel', () => {
  contractSetup();

  const LOADING_PANEL_NAME = 'Contract loading panel';

  it('shows a dialog inside the hydrating panel test ID while the chat loads, and hides it after', async () => {
    const backend = fakeBackend();
    const { instance } = await contractChat({
      strings: { aria_hydrationPanel: LOADING_PANEL_NAME },
      messaging: { customSendMessage: backend.customSendMessage },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    const sent = await backend.next();
    expect(instance.state.get().status).toBe('loading');
    await waitFor(() =>
      expect(
        isShownWithin(
          byRole('dialog', LOADING_PANEL_NAME),
          getByTestId(PageObjectId.HYDRATING_PANEL)
        )
      ).toBe(true)
    );

    await act(async () => {
      sent.resolve();
    });
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    await waitFor(() =>
      expect(allByRole('dialog', LOADING_PANEL_NAME)).toEqual([])
    );
  });
});
