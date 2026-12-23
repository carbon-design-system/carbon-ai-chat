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
  BusEventHeaderMenuClick,
  BusEventType,
  BusEventViewPreChange,
  ChatContainerProps,
  ChatInstance,
  HeaderMenuClickType,
  HistoryItem,
  PageObjectId,
  PanelType,
  PersistableState,
  PublicConfig,
  ViewType,
  readCarbonChatSession,
} from '../../../aiChatEntry';
import {
  DANA,
  WELCOME,
  acceptDisclaimer,
  byRole,
  byTestId,
  changeView,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  fakeDesk,
  getByTestId,
  handlerErrorLog,
  pause,
  recordEvents,
  sendSources,
  shownText,
  textResponse,
} from '../helpers/contract';

// Copy the tests set through `strings`, so they find controls by an accessible
// name they own rather than by the chat's default text.
const STRINGS = {
  header_overflowMenu_options: 'Contract menu',
  homeScreen_overflowMenuHomeScreen: 'Contract home entry',
  homeScreen_returnToHome: 'Contract back',
};

/**
 * Mounts a chat with the test strings, opens the main window, and leaves the
 * home screen (a response closes it), so the header shows its navigation.
 */
async function openConversation(config: Partial<PublicConfig> = {}) {
  const mount = await contractChat({
    ...config,
    strings: { ...STRINGS, ...config.strings },
    messaging: { skipWelcome: true, ...config.messaging },
  });
  await changeView(mount.instance, ViewType.MAIN_WINDOW);
  await act(() =>
    mount.instance.messaging.addMessage(textResponse('Hi', 'r1'))
  );
  return mount;
}

function menuClicks(
  events: ReturnType<typeof recordEvents>,
  clickType?: HeaderMenuClickType
): BusEventHeaderMenuClick[] {
  return events
    .of<BusEventHeaderMenuClick>(BusEventType.HEADER_MENU_CLICK)
    .filter((event) => !clickType || event.clickType === clickType);
}

/** A click event's host-visible fields. */
function summary(event: BusEventHeaderMenuClick) {
  return {
    clickType: event.clickType,
    menuItemIndex: event.menuItemIndex,
    menuItemText: event.menuItemText,
  };
}

// @covers event.header:menuClick config.header.menuOptions config.homescreen.isOn
describe('header:menuClick from the overflow menu', () => {
  contractSetup();

  it('fires overflowMenuOpened, with no index or text, when the user opens the menu', async () => {
    const { instance } = await openConversation({
      header: { menuOptions: [{ text: 'Option A', handler: () => {} }] },
    });
    const events = recordEvents(instance, [BusEventType.HEADER_MENU_CLICK]);
    await click(byRole('button', STRINGS.header_overflowMenu_options));
    expect(menuClicks(events).map(summary)).toEqual([
      {
        clickType: HeaderMenuClickType.OVERFLOW_MENU_OPENED,
        menuItemIndex: undefined,
        menuItemText: undefined,
      },
    ]);
  });

  it('fires overflowMenuItem with the index and text, then calls only that option handler', async () => {
    const order: string[] = [];
    const handlerA = vi.fn(() => order.push('handler A'));
    const handlerB = vi.fn(() => order.push('handler B'));
    const { instance } = await openConversation({
      header: {
        menuOptions: [
          { text: 'Option A', handler: handlerA, testId: 'contract-a' },
          { text: 'Option B', handler: handlerB, testId: 'contract-b' },
        ],
      },
    });
    instance.on({
      type: BusEventType.HEADER_MENU_CLICK,
      handler: (event: BusEventHeaderMenuClick) => order.push(event.clickType),
    });
    const events = recordEvents(instance, [BusEventType.HEADER_MENU_CLICK]);
    await click(getByTestId('contract-b'));
    // Only the item event is pinned. In jsdom the item's click also bubbles to
    // the menu button, which fires a second, overflowMenuOpened event; whether
    // a browser does the same is unverified (MAIN-NOTES M46).
    expect(
      menuClicks(events, HeaderMenuClickType.OVERFLOW_MENU_ITEM).map(summary)
    ).toEqual([
      {
        clickType: HeaderMenuClickType.OVERFLOW_MENU_ITEM,
        menuItemIndex: 1,
        menuItemText: 'Option B',
      },
    ]);
    expect(handlerA).not.toHaveBeenCalled();
    expect(handlerB).toHaveBeenCalledTimes(1);
    expect(order.indexOf('overflowMenuItem')).toBeLessThan(
      order.indexOf('handler B')
    );
  });

  it('counts the built-in home screen entry first, so custom options shift by one', async () => {
    const handler = vi.fn();
    const { instance } = await openConversation({
      homescreen: { isOn: true, greeting: 'Welcome' },
      header: {
        menuOptions: [{ text: 'Option A', handler, testId: 'contract-a' }],
      },
    });
    const events = recordEvents(instance, [BusEventType.HEADER_MENU_CLICK]);
    await click(getByTestId('contract-a'));
    expect(
      menuClicks(events, HeaderMenuClickType.OVERFLOW_MENU_ITEM).map(summary)
    ).toEqual([
      {
        clickType: HeaderMenuClickType.OVERFLOW_MENU_ITEM,
        menuItemIndex: 1,
        menuItemText: 'Option A',
      },
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('fires overflowMenuItem at index 0 for the home screen entry, then opens the home screen', async () => {
    const { instance } = await openConversation({
      homescreen: { isOn: true, greeting: 'Welcome' },
      header: { menuOptions: [{ text: 'Option A', handler: () => {} }] },
    });
    expect(instance.getState().homeScreenState.isHomeScreenOpen).toBe(false);
    const openWhenFired: boolean[] = [];
    instance.on({
      type: BusEventType.HEADER_MENU_CLICK,
      handler: () =>
        openWhenFired.push(
          instance.getState().homeScreenState.isHomeScreenOpen
        ),
    });
    const events = recordEvents(instance, [BusEventType.HEADER_MENU_CLICK]);
    await click(byRole('menuitem', STRINGS.homeScreen_overflowMenuHomeScreen));
    const itemClicks = menuClicks(
      events,
      HeaderMenuClickType.OVERFLOW_MENU_ITEM
    );
    expect(itemClicks.map(summary)).toEqual([
      {
        clickType: HeaderMenuClickType.OVERFLOW_MENU_ITEM,
        menuItemIndex: 0,
        menuItemText: STRINGS.homeScreen_overflowMenuHomeScreen,
      },
    ]);
    expect(openWhenFired[events.events.indexOf(itemClicks[0])]).toBe(false);
    await waitFor(() =>
      expect(instance.getState().homeScreenState.isHomeScreenOpen).toBe(true)
    );
  });

  it('fires no overflowMenuItem for a link option', async () => {
    const { instance } = await openConversation({
      header: {
        menuOptions: [
          { text: 'Docs', href: '#contract-docs', testId: 'contract-link' },
        ],
      },
    });
    const option = getByTestId('contract-link');
    expect(byRole('menuitem', 'Docs')).toBe(option);
    // Carbon v12 menu items have no anchor. Activating the option opens its
    // href, so the click below lands on real navigation rather than nothing.
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const events = recordEvents(instance, [BusEventType.HEADER_MENU_CLICK]);
    await click(option);
    expect(open).toHaveBeenCalledWith('#contract-docs', '_self', 'noopener');
    expect(menuClicks(events, HeaderMenuClickType.OVERFLOW_MENU_ITEM)).toEqual(
      []
    );
  });
});

// @covers event.header:menuClick state.homeScreenState.isHomeScreenOpen
// @covers config.homescreen.isOn
describe('header:menuClick from the home screen button', () => {
  contractSetup();

  it('fires homescreenButton with the button label, before the home screen opens', async () => {
    const { instance } = await openConversation({
      homescreen: { isOn: true, greeting: 'Welcome' },
    });
    const openWhenFired: boolean[] = [];
    instance.on({
      type: BusEventType.HEADER_MENU_CLICK,
      handler: () =>
        openWhenFired.push(
          instance.getState().homeScreenState.isHomeScreenOpen
        ),
    });
    const events = recordEvents(instance, [BusEventType.HEADER_MENU_CLICK]);
    await click(byRole('button', STRINGS.homeScreen_returnToHome));
    expect(menuClicks(events).map(summary)).toEqual([
      {
        clickType: HeaderMenuClickType.HOMESCREEN_BUTTON,
        menuItemIndex: undefined,
        menuItemText: STRINGS.homeScreen_returnToHome,
      },
    ]);
    expect(openWhenFired).toEqual([false]);
    await waitFor(() =>
      expect(instance.getState().homeScreenState.isHomeScreenOpen).toBe(true)
    );
  });
});

const DISCLAIMER = {
  isOn: true,
  disclaimerHTML: '<p>Contract terms of use</p>',
};

/** Props for a chat that opens with the disclaimer on. */
function disclaimerProps(
  disclaimer = DISCLAIMER,
  extra: Partial<ChatContainerProps> = {}
): Partial<ChatContainerProps> {
  return {
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    disclaimer,
    ...extra,
  };
}

function hostname(): string {
  return window.location.hostname;
}

// @covers event.disclaimerAccepted state.disclaimersAccepted
// @covers config.disclaimer config.disclaimer.isOn config.disclaimer.disclaimerHTML
describe('disclaimer acceptance', () => {
  contractSetup();

  it('shows the disclaimer HTML in the disclaimer panel, with nothing accepted', async () => {
    const { instance } = await contractChat(disclaimerProps());
    await waitFor(() =>
      expect(shownText(getByTestId(PageObjectId.DISCLAIMER_PANEL))).toContain(
        'Contract terms of use'
      )
    );
    expect(instance.getState().disclaimersAccepted).toEqual({});
  });

  it('draws no disclaimer panel when isOn is false, and loads on open', async () => {
    const counter = loadCounter();
    await contractChat(
      disclaimerProps(
        { ...DISCLAIMER, isOn: false },
        { messaging: counter.messaging }
      )
    );
    expect(byTestId(PageObjectId.DISCLAIMER_PANEL)).toBeNull();
    expect(byTestId(PageObjectId.DISCLAIMER_ACCEPT_BUTTON)).toBeNull();
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });

  it('fires disclaimerAccepted once when the user accepts, after recording it under the page hostname', async () => {
    const { instance } = await contractChat(disclaimerProps());
    const seenInHandler: unknown[] = [];
    instance.on({
      type: BusEventType.DISCLAIMER_ACCEPTED,
      handler: () =>
        seenInHandler.push(instance.getState().disclaimersAccepted),
    });
    const events = recordEvents(instance, [BusEventType.DISCLAIMER_ACCEPTED]);
    await acceptDisclaimer(instance);
    expect(events.types()).toEqual(['disclaimerAccepted']);
    expect(seenInHandler).toEqual([{ [hostname()]: true }]);
    expect(instance.getState().disclaimersAccepted).toEqual({
      [hostname()]: true,
    });
  });

  it('keeps acceptance across a remount in the same session, firing nothing', async () => {
    const first = await contractChat(disclaimerProps());
    await acceptDisclaimer(first.instance);
    first.unmount();
    const fired: string[] = [];
    const second = await contractChat(
      disclaimerProps(DISCLAIMER, {
        onBeforeRender: (instance: ChatInstance) => {
          instance.on({
            type: BusEventType.DISCLAIMER_ACCEPTED,
            handler: (event) => fired.push(event.type),
          });
        },
      })
    );
    expect(second.instance.getState().disclaimersAccepted).toEqual({
      [hostname()]: true,
    });
    expect(fired).toEqual([]);
  });

  it('asks again when the disclaimer HTML changes, and fires again on the next accept', async () => {
    const { instance, rerender } = await contractChat(disclaimerProps());
    await acceptDisclaimer(instance);
    const events = recordEvents(instance, [BusEventType.DISCLAIMER_ACCEPTED]);
    const changed = { isOn: true, disclaimerHTML: '<p>New contract terms</p>' };
    await rerender(disclaimerProps(changed));
    // `main` marks the hostname `false` rather than removing it.
    await waitFor(() =>
      expect(instance.getState().disclaimersAccepted).toEqual({
        [hostname()]: false,
      })
    );
    await waitFor(() =>
      expect(shownText(getByTestId(PageObjectId.DISCLAIMER_PANEL))).toContain(
        'New contract terms'
      )
    );
    await acceptDisclaimer(instance);
    expect(events.types()).toEqual(['disclaimerAccepted']);
    expect(instance.getState().disclaimersAccepted).toEqual({
      [hostname()]: true,
    });
  });
});

/** A backend that counts what reaches it: history loads and welcome requests. */
function loadCounter() {
  const backend = fakeBackend({ autoResolve: true });
  const customLoadHistory = vi.fn(async (): Promise<HistoryItem[]> => []);
  return {
    backend,
    customLoadHistory,
    messaging: {
      skipWelcome: false,
      customSendMessage: backend.customSendMessage,
      customLoadHistory,
    },
    /** History loads, welcome requests, and every request of any kind. */
    counts: () => ({
      history: customLoadHistory.mock.calls.length,
      welcomes: sendSources(backend).filter((source) => source === WELCOME)
        .length,
      sends: backend.requests.length,
    }),
  };
}

const NOTHING = { history: 0, welcomes: 0, sends: 0 };
const ONE_LOAD = { history: 1, welcomes: 1, sends: 1 };

/** Props for a chat with the disclaimer on whose loads `counter` counts. */
function heldProps(
  counter: ReturnType<typeof loadCounter>,
  extra: Partial<ChatContainerProps> = {}
): Partial<ChatContainerProps> {
  return disclaimerProps(DISCLAIMER, {
    messaging: counter.messaging,
    ...extra,
  });
}

/** Records whether `promise` has settled, and how. */
function track(promise: Promise<unknown>) {
  const outcome: {
    state: 'pending' | 'resolved' | 'rejected';
    error?: unknown;
  } = { state: 'pending' };
  promise.then(
    () => {
      outcome.state = 'resolved';
    },
    (error) => {
      outcome.state = 'rejected';
      outcome.error = error;
    }
  );
  return outcome;
}

const OPEN_VIEW = { launcher: false, mainWindow: true };

/** Whether the disclaimer panel is open. */
function disclaimerShows(): boolean {
  return Boolean(byTestId(PageObjectId.DISCLAIMER_PANEL)?.hasAttribute('open'));
}

// @covers config.disclaimer.isOn config.messaging.customLoadHistory
// @covers instance.messaging.send instance.serviceDesk.startConversation
// @covers instance.messaging.restartConversation instance.messaging.clearConversation
// @covers config.persistedState.initialState config.lifecycle.onUnmount
// @covers event.disclaimerAccepted event.view:pre:change
describe('the disclaimer holds the load', () => {
  contractSetup();

  it('loads nothing until the user accepts, with the chat open at boot', async () => {
    const counter = loadCounter();
    await contractChat(heldProps(counter));
    await pause();
    expect(counter.counts()).toEqual(NOTHING);
    expect(disclaimerShows()).toBe(true);
  });

  it('loads nothing until the user accepts, with the chat opened later', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(
      heldProps(counter, { openChatByDefault: false })
    );
    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause();
    expect(instance.getState().viewState.mainWindow).toBe(true);
    expect(counter.counts()).toEqual(NOTHING);
    expect(disclaimerShows()).toBe(true);
  });

  it('loads once when the user accepts, after an async disclaimerAccepted handler runs', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(heldProps(counter));
    const seenInHandler: ReturnType<typeof counter.counts>[] = [];
    instance.on({
      type: BusEventType.DISCLAIMER_ACCEPTED,
      handler: async () => {
        await pause(10);
        seenInHandler.push(counter.counts());
      },
    });
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
    expect(seenInHandler).toEqual([NOTHING]);
  });

  it('reconnects a saved agent chat only after the user accepts', async () => {
    const counter = loadCounter();
    const reconnect = vi.fn(async () => true);
    const desk = fakeDesk({ reconnect });
    const { instance } = await contractChat(
      heldProps(counter, {
        serviceDeskFactory: desk.factory,
        persistedState: {
          initialState: {
            viewState: OPEN_VIEW,
            humanAgentState: {
              isConnected: true,
              isSuspended: false,
              responseUserProfile: DANA,
              responseUserProfiles: {},
            },
          } as PersistableState,
        },
      })
    );
    await pause();
    expect(reconnect).not.toHaveBeenCalled();
    expect(counter.counts().history).toBe(0);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(reconnect).toHaveBeenCalledTimes(1));
    expect(counter.counts().history).toBe(1);
  });

  it('loads at once when it restores an acceptance', async () => {
    const counter = loadCounter();
    await contractChat(
      heldProps(counter, {
        persistedState: {
          initialState: {
            viewState: OPEN_VIEW,
            disclaimersAccepted: { [hostname()]: true },
          } as PersistableState,
        },
      })
    );
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
    expect(disclaimerShows()).toBe(false);
  });

  it('loads once when the disclaimer turns off while it holds the load', async () => {
    const counter = loadCounter();
    const { rerender } = await contractChat(heldProps(counter));
    await pause();
    expect(counter.counts()).toEqual(NOTHING);
    await rerender(
      disclaimerProps(
        { ...DISCLAIMER, isOn: false },
        { messaging: counter.messaging }
      )
    );
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });

  it('loads nothing on a restart while it holds the load, and loads once on accept', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(heldProps(counter));
    await act(() => instance.messaging.restartConversation());
    await pause();
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });

  it('still loads once on accept after a clear while it holds the load', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(heldProps(counter));
    await act(() => instance.messaging.clearConversation());
    await pause();
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });

  it('holds the load when a view:pre:change handler forces the window open', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(
      heldProps(counter, {
        openChatByDefault: false,
        onBeforeRender: (handed: ChatInstance) => {
          handed.on({
            type: BusEventType.VIEW_PRE_CHANGE,
            handler: (event: BusEventViewPreChange) => {
              event.newViewState = { ...event.newViewState, mainWindow: true };
            },
          });
        },
      })
    );
    await pause();
    expect(instance.getState().viewState.mainWindow).toBe(true);
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });

  it('holds a restart’s welcome again after a disclaimer change clears the acceptance', async () => {
    const counter = loadCounter();
    const { instance, rerender } = await contractChat(heldProps(counter));
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
    const changed = { isOn: true, disclaimerHTML: '<p>New contract terms</p>' };
    await rerender(disclaimerProps(changed, { messaging: counter.messaging }));
    await waitFor(() =>
      expect(instance.getState().disclaimersAccepted[hostname()]).toBe(false)
    );
    await act(() => instance.messaging.restartConversation());
    await pause();
    expect(counter.counts().welcomes).toBe(1);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts().welcomes).toBe(2));
  });

  it('shows the disclaimer again after a destroying remount, and holds that mount’s load', async () => {
    const lifecycle = { reuseInstance: true, onUnmount: 'destroy' as const };
    const namespace = 'disclaimer-destroy';
    const firstCounter = loadCounter();
    const first = await contractChat(
      heldProps(firstCounter, { namespace, lifecycle })
    );
    await acceptDisclaimer(first.instance);
    await waitFor(() => expect(firstCounter.counts()).toEqual(ONE_LOAD));
    await act(async () => first.unmount());
    await waitFor(() => expect(readCarbonChatSession(namespace)).toBeNull());
    const counter = loadCounter();
    const second = await contractChat(
      heldProps(counter, { namespace, lifecycle })
    );
    await pause();
    expect(disclaimerShows()).toBe(true);
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(second.instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });
});

// @covers instance.messaging.send instance.serviceDesk.startConversation
// @covers config.disclaimer.isOn
describe('host calls while the disclaimer holds the load', () => {
  contractSetup();

  it('holds a send until the user accepts, then loads with it in the welcome’s place', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(heldProps(counter));
    const sending = track(instance.messaging.send('hi'));
    await pause();
    expect(sending.state).toBe('pending');
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(sending.state).toBe('resolved'));
    expect(counter.counts().history).toBe(1);
    expect(counter.backend.texts()).toEqual(['hi']);
  });

  it('starts held calls in the order they were made', async () => {
    const counter = loadCounter();
    const desk = fakeDesk();
    const { instance } = await contractChat(
      heldProps(counter, { serviceDeskFactory: desk.factory })
    );
    const first = instance.messaging.send('one');
    const starting = instance.serviceDesk.startConversation();
    const second = instance.messaging.send('two');
    await pause();
    expect(counter.counts()).toEqual(NOTHING);
    expect(desk.desk.startChat).not.toHaveBeenCalled();
    await acceptDisclaimer(instance);
    await act(() => Promise.all([first, starting, second]));
    expect(counter.counts().history).toBe(1);
    expect(counter.backend.texts()).toEqual(['one', 'two']);
    expect(desk.desk.startChat).toHaveBeenCalledTimes(1);
  });

  it('runs a send made from a disclaimerAccepted handler at once', async () => {
    const counter = loadCounter();
    const { instance } = await contractChat(heldProps(counter));
    let sending: ReturnType<typeof track> | undefined;
    instance.on({
      type: BusEventType.DISCLAIMER_ACCEPTED,
      handler: async () => {
        const send = instance.messaging.send('consent');
        sending = track(send);
        await send;
      },
    });
    await acceptDisclaimer(instance);
    await waitFor(() => expect(sending?.state).toBe('resolved'));
    await waitFor(() => expect(counter.counts().history).toBe(1));
    expect(counter.backend.texts()).toEqual(['consent']);
  });

  it('holds startConversation until the user accepts, and sends no welcome', async () => {
    const counter = loadCounter();
    const desk = fakeDesk();
    const { instance } = await contractChat(
      heldProps(counter, { serviceDeskFactory: desk.factory })
    );
    const starting = track(instance.serviceDesk.startConversation());
    await pause();
    expect(starting.state).toBe('pending');
    expect(desk.desk.startChat).not.toHaveBeenCalled();
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(instance);
    await waitFor(() => expect(starting.state).toBe('resolved'));
    expect(desk.desk.startChat).toHaveBeenCalledTimes(1);
    expect(counter.counts()).toEqual({ history: 1, welcomes: 0, sends: 0 });
  });

  it('settles a held send unsent and rejects a held start when the conversation restarts', async () => {
    const counter = loadCounter();
    const desk = fakeDesk();
    const { instance } = await contractChat(
      heldProps(counter, { serviceDeskFactory: desk.factory })
    );
    const sending = track(instance.messaging.send('hi'));
    const starting = track(instance.serviceDesk.startConversation());
    await pause();
    await act(() => instance.messaging.restartConversation());
    await waitFor(() => expect(sending.state).toBe('resolved'));
    await waitFor(() => expect(starting.state).toBe('rejected'));
    expect(String(starting.error)).toContain('restarted');
    expect(counter.counts()).toEqual(NOTHING);
    expect(desk.desk.startChat).not.toHaveBeenCalled();
    await acceptDisclaimer(instance);
    await waitFor(() => expect(counter.counts()).toEqual(ONE_LOAD));
  });

  it('settles a held send unsent and rejects a held start when the chat is removed', async () => {
    const counter = loadCounter();
    const desk = fakeDesk();
    const { instance, unmount } = await contractChat(
      heldProps(counter, { serviceDeskFactory: desk.factory })
    );
    const sending = track(instance.messaging.send('hi'));
    const starting = track(instance.serviceDesk.startConversation());
    await pause();
    await act(async () => unmount());
    await waitFor(() => expect(sending.state).toBe('resolved'));
    await waitFor(() => expect(starting.state).toBe('rejected'));
    expect(String(starting.error)).toContain('removed');
    expect(counter.counts()).toEqual(NOTHING);
  });

  it('holds a send made between mounts until the adopting mount’s user accepts', async () => {
    const counter = loadCounter();
    const props = heldProps(counter, {
      namespace: 'disclaimer-adopt',
      lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
    });
    const first = await contractChat(props);
    await act(async () => first.unmount());
    const sending = track(first.instance.messaging.send('hi'));
    await pause();
    expect(sending.state).toBe('pending');
    expect(counter.counts()).toEqual(NOTHING);
    const second = await contractChat(props);
    await pause();
    expect(disclaimerShows()).toBe(true);
    expect(counter.counts()).toEqual(NOTHING);
    await acceptDisclaimer(second.instance);
    await waitFor(() => expect(sending.state).toBe('resolved'));
    expect(counter.counts().history).toBe(1);
    expect(counter.backend.texts()).toEqual(['hi']);
  });
});

/** A handler that throws `error`. */
function thrower(error: Error) {
  return () => {
    throw error;
  };
}

const HISTORY_STRINGS = {
  history_new_chat: 'Contract new chat',
  history_view_chats: 'Contract view chats',
};

// @covers instance.on event.header:menuClick event.disclaimerAccepted
// @covers event.history:newChat event.historyPanel:pre:open
// @covers config.history.isOn state.customPanels.history.isOpen
describe('a throwing handler for an event the user fires', () => {
  contractSetup();
  const handlerErrors = handlerErrorLog();

  it('logs a header:menuClick handler error, and the menu click still runs its option', async () => {
    const optionHandler = vi.fn();
    const { instance } = await openConversation({
      header: {
        menuOptions: [
          { text: 'Option A', handler: optionHandler, testId: 'contract-a' },
        ],
      },
    });
    handlerErrors.watch();
    const error = new Error('menu handler failed');
    instance.on({
      type: BusEventType.HEADER_MENU_CLICK,
      handler: thrower(error),
    });
    await click(getByTestId('contract-a'));
    await handlerErrors.expectLogged(BusEventType.HEADER_MENU_CLICK, error);
    expect(optionHandler).toHaveBeenCalledTimes(1);
  });

  it('logs a disclaimerAccepted handler error, and the acceptance is still recorded', async () => {
    const { instance } = await contractChat(disclaimerProps());
    handlerErrors.watch();
    const error = new Error('disclaimer handler failed');
    instance.on({
      type: BusEventType.DISCLAIMER_ACCEPTED,
      handler: thrower(error),
    });
    await acceptDisclaimer(instance);
    await handlerErrors.expectLogged(BusEventType.DISCLAIMER_ACCEPTED, error);
    expect(instance.getState().disclaimersAccepted).toEqual({
      [hostname()]: true,
    });
  });

  it('logs a history:newChat handler error from the mobile history menu, and the menu still works', async () => {
    const { instance } = await openConversation({
      history: { isOn: true },
      strings: HISTORY_STRINGS,
    });
    handlerErrors.watch();
    const error = new Error('new chat handler failed');
    instance.on({
      type: BusEventType.HISTORY_PANEL_NEW_CHAT,
      handler: thrower(error),
    });
    await click(byRole('menuitem', HISTORY_STRINGS.history_new_chat));
    await handlerErrors.expectLogged(
      BusEventType.HISTORY_PANEL_NEW_CHAT,
      error
    );
    await click(byRole('menuitem', HISTORY_STRINGS.history_view_chats));
    await waitFor(() =>
      expect(instance.getState().customPanels.history.isOpen).toBe(true)
    );
  });

  it('logs a historyPanel:pre:open handler error from the mobile history menu, and the panel still opens', async () => {
    const { instance } = await openConversation({
      history: { isOn: true },
      strings: HISTORY_STRINGS,
    });
    handlerErrors.watch();
    const error = new Error('pre:open handler failed');
    instance.on({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: thrower(error),
    });
    await click(byRole('menuitem', HISTORY_STRINGS.history_view_chats));
    await handlerErrors.expectLogged(
      BusEventType.HISTORY_PANEL_PRE_OPEN,
      error
    );
    await waitFor(() =>
      expect(instance.getState().customPanels.history.isOpen).toBe(true)
    );
  });
});

// @covers event.customPanel:pre:open event.customPanel:open
// @covers event.customPanel:pre:close event.customPanel:close
// @covers instance.customPanels.getPanel().open
// @covers instance.customPanels.getPanel().close
// @covers state.customPanels.default.isOpen
describe('a throwing handler for a default custom panel event', () => {
  contractSetup();
  const handlerErrors = handlerErrorLog();

  // After customPanel:open fires, the chat's only remaining step is to move
  // focus into the panel, and jsdom can't show that: finding the first
  // focusable element needs layout. So a break that skips the step when a
  // handler throws passes here. The open and close checks below fail when
  // the panel itself stops opening or closing.
  it('logs a customPanel:open handler error, and the panel still opens and closes', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    const events = recordEvents(instance, [
      BusEventType.CUSTOM_PANEL_PRE_OPEN,
      BusEventType.CUSTOM_PANEL_OPEN,
      BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      BusEventType.CUSTOM_PANEL_CLOSE,
    ]);
    handlerErrors.watch();
    const error = new Error('panel open handler failed');
    instance.on({
      type: BusEventType.CUSTOM_PANEL_OPEN,
      handler: thrower(error),
    });
    const panel = instance.customPanels.getPanel(PanelType.DEFAULT);

    await act(() => panel.open({ disableAnimation: true }));
    await waitFor(() =>
      expect(events.types()).toContain(BusEventType.CUSTOM_PANEL_OPEN)
    );
    await handlerErrors.expectLogged(BusEventType.CUSTOM_PANEL_OPEN, error);
    expect(instance.getState().customPanels.default.isOpen).toBe(true);

    await act(() => panel.close());
    await waitFor(() =>
      expect(events.types()).toEqual([
        BusEventType.CUSTOM_PANEL_PRE_OPEN,
        BusEventType.CUSTOM_PANEL_OPEN,
        BusEventType.CUSTOM_PANEL_PRE_CLOSE,
        BusEventType.CUSTOM_PANEL_CLOSE,
      ])
    );
    expect(instance.getState().customPanels.default.isOpen).toBe(false);
  });
});
