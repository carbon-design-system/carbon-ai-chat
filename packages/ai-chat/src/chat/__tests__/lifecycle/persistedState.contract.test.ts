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
  BusEventViewPreChange,
  ChatInstance,
  MessageSendSource,
  PersistableState,
  PublicConfig,
  ViewType,
} from '../../../aiChatEntry';
import {
  DANA,
  acceptDisclaimer,
  addConnect,
  changeView,
  contractChat,
  contractSetup,
  fakeBackend,
  fakeDesk,
  openChat,
  pause,
  showUnread,
  textResponse,
  typeText,
} from '../helpers/contract';

const CLOSED = { launcher: true, mainWindow: false };
const OPEN = { launcher: false, mainWindow: true };

/** Every field of `PersistableState`, in a stable order. */
const PERSISTABLE_KEYS = [
  'disclaimersAccepted',
  'hasSentNonWelcomeMessage',
  'homeScreenState',
  'humanAgentState',
  'launcherIsExpanded',
  'launcherShouldStartCallToActionCounterIfEnabled',
  'showUnreadIndicator',
  'viewState',
];

/** A host's `onStateChange` that keeps every value it gets. */
function stateRecorder() {
  const values: PersistableState[] = [];
  return {
    onStateChange: (state: PersistableState) => {
      values.push(state);
    },
    values,
    last: () => values[values.length - 1],
  };
}

/** Mounts a chat whose welcome requests the backend answers at once. */
async function mountWith(config: Partial<PublicConfig>) {
  const backend = fakeBackend({ autoResolve: true });
  const chat = await contractChat({
    ...config,
    messaging: {
      customSendMessage: backend.customSendMessage,
      ...config.messaging,
    },
  });
  return { ...chat, backend };
}

// @covers config.persistedState config.persistedState.initialState
// @covers state.hasSentNonWelcomeMessage state.disclaimersAccepted
// @covers state.homeScreenState state.homeScreenState.isHomeScreenOpen
// @covers state.homeScreenState.showBackToAssistant state.showUnreadIndicator
// @covers state.launcherIsExpanded
// @covers state.launcherShouldStartCallToActionCounterIfEnabled state.viewState
describe('persistedState.initialState', () => {
  contractSetup();

  it('boots the saved fields from it', async () => {
    const hostname = window.location.hostname;
    const { instance } = await mountWith({
      persistedState: {
        initialState: {
          viewState: CLOSED,
          showUnreadIndicator: true,
          hasSentNonWelcomeMessage: true,
          disclaimersAccepted: { [hostname]: true },
          homeScreenState: {
            isHomeScreenOpen: true,
            showBackToAssistant: true,
          },
        },
      },
    });
    const state = instance.getState();
    expect(state.viewState).toEqual(CLOSED);
    expect(state.showUnreadIndicator).toBe(true);
    expect(state.hasSentNonWelcomeMessage).toBe(true);
    expect(state.disclaimersAccepted).toEqual({ [hostname]: true });
    expect(state.homeScreenState).toEqual({
      isHomeScreenOpen: true,
      showBackToAssistant: true,
    });
    expect(Object.keys(instance.state.get())).not.toContain(
      'wasLoadedFromBrowser'
    );
  });

  it('never restores an expanded launcher or a pending call to action', async () => {
    const { instance } = await mountWith({
      persistedState: {
        initialState: {
          viewState: CLOSED,
          launcherIsExpanded: true,
          launcherShouldStartCallToActionCounterIfEnabled: true,
        },
      },
    });
    expect(instance.getState().launcherIsExpanded).toBe(false);
    expect(
      instance.getState().launcherShouldStartCallToActionCounterIfEnabled
    ).toBe(false);
  });

  it('opens the main window at load when its view has it open, and sends the welcome', async () => {
    const { instance, backend } = await mountWith({
      persistedState: {
        initialState: { viewState: OPEN },
      },
    });
    expect(instance.getState().viewState).toEqual(OPEN);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    const welcome = await backend.next();
    expect(welcome.options.busEventSend.source).toBe(
      MessageSendSource.WELCOME_REQUEST
    );
  });

  it('wins over openChatByDefault: a closed view stays closed and sends nothing', async () => {
    const { instance, backend } = await mountWith({
      openChatByDefault: true,
      persistedState: {
        initialState: { viewState: CLOSED },
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(CLOSED);
    expect(backend.requests).toHaveLength(0);
  });

  it('boots a partial value with the fields it leaves out at their defaults, so the launcher shows', async () => {
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { initialState: { hasSentNonWelcomeMessage: true } },
    });
    await pause();
    const state = instance.state.get();
    expect(state.viewState).toEqual(CLOSED);
    expect(state.hasSentNonWelcomeMessage).toBe(true);
    expect(state.disclaimersAccepted).toEqual({});
  });

  // @covers config.openChatByDefault
  it('lets openChatByDefault open the main window when it gives no viewState, and sends the welcome', async () => {
    const { instance, backend } = await mountWith({
      openChatByDefault: true,
      persistedState: { initialState: {} },
    });
    expect(instance.state.get().viewState).toEqual(OPEN);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    const welcome = await backend.next();
    expect(welcome.options.busEventSend.source).toBe(
      MessageSendSource.WELCOME_REQUEST
    );
  });

  // @covers config.openChatByDefault
  it('keeps the fields it gives when openChatByDefault opens the main window', async () => {
    const hostname = window.location.hostname;
    const { instance } = await mountWith({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: { disclaimersAccepted: { [hostname]: true } },
      },
    });
    const state = instance.state.get();
    expect(state.viewState).toEqual(OPEN);
    expect(state.disclaimersAccepted).toEqual({ [hostname]: true });
  });

  // @covers config.openChatByDefault config.namespace
  it.each([
    [
      'a value onStateChange gave',
      async (): Promise<Partial<PersistableState>> => {
        const recorder = stateRecorder();
        const source = await mountWith({
          namespace: 'precedence-saved',
          messaging: { skipWelcome: true },
          persistedState: { onStateChange: recorder.onStateChange },
        });
        await pause();
        source.unmount();
        return recorder.last();
      },
    ],
    [
      'a value the host built',
      async (): Promise<Partial<PersistableState>> => ({
        viewState: CLOSED,
        hasSentNonWelcomeMessage: true,
      }),
    ],
  ])(
    'treats %s the same: its viewState wins over openChatByDefault, and without one openChatByDefault opens',
    async (_source, savedValue) => {
      const saved = await savedValue();
      expect(saved.viewState).toEqual(CLOSED);
      const kept = await mountWith({
        namespace: 'precedence-kept',
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        persistedState: { initialState: saved },
      });
      await pause();
      expect(kept.instance.state.get().viewState).toEqual(CLOSED);
      kept.unmount();

      const { viewState: _viewState, ...withoutView } = saved;
      const opened = await mountWith({
        namespace: 'precedence-opened',
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        persistedState: { initialState: withoutView },
      });
      expect(opened.instance.state.get().viewState).toEqual(OPEN);
    }
  );

  it('sends the welcome on open even when it says a message was sent', async () => {
    const { instance, backend } = await mountWith({
      persistedState: {
        initialState: {
          viewState: CLOSED,
          hasSentNonWelcomeMessage: true,
        },
      },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    const welcome = await backend.next();
    expect(welcome.options.busEventSend.source).toBe(
      MessageSendSource.WELCOME_REQUEST
    );
  });
});

// @covers config.persistedState config.persistedState.onStateChange
// @covers state.viewState state.showUnreadIndicator state.hasSentNonWelcomeMessage
// @covers state.input.rawValue
describe('persistedState.onStateChange', () => {
  contractSetup();

  // MAIN-NOTES M79: compare values while retaining real initial view transitions.
  it('reports the initial launcher transition once', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(CLOSED);
    expect(recorder.values.map((value) => value.viewState)).toEqual([CLOSED]);
  });

  // @covers config.openChatByDefault
  it('reports the initial openChatByDefault transition once', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(OPEN);
    expect(recorder.values.map((value) => value.viewState)).toEqual([OPEN]);
  });

  it('is not called at mount when the explicit all-closed view stays unchanged', async () => {
    const recorder = stateRecorder();
    const allClosed = { launcher: false, mainWindow: false };
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: { viewState: allClosed } as PersistableState,
        onStateChange: recorder.onStateChange,
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(allClosed);
    expect(recorder.values).toEqual([]);
  });

  it('reports the initial restored open transition once', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: { viewState: OPEN } as PersistableState,
        onStateChange: recorder.onStateChange,
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(OPEN);
    expect(recorder.values.map((value) => value.viewState)).toEqual([OPEN]);
  });

  // @covers config.openChatByDefault event.view:pre:change
  it('reports a later open after a view:pre:change handler cancels the mount’s open', async () => {
    const recorder = stateRecorder();
    let cancelled = false;
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      onBeforeRender: (handed: ChatInstance) => {
        handed.on({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: (event: BusEventViewPreChange) => {
            if (!cancelled) {
              cancelled = true;
              event.cancelViewChange = true;
            }
          },
        });
      },
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await pause();
    expect(cancelled).toBe(true);
    expect(instance.getState().viewState.mainWindow).toBe(false);
    expect(recorder.values).toEqual([]);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(recorder.values.map((value) => value.viewState)).toEqual([OPEN]);
  });

  it('reports one view change once, with the whole PersistableState and no bookkeeping', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    recorder.values.length = 0;
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(recorder.values).toHaveLength(1);
    const [reported] = recorder.values;
    expect(Object.keys(reported).sort()).toEqual(PERSISTABLE_KEYS);
    expect(reported.viewState).toEqual(OPEN);
    expect(reported.hasSentNonWelcomeMessage).toBe(false);
    expect(reported.disclaimersAccepted).toEqual({});
  });

  it('reports each change once, with its latest value', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    recorder.values.length = 0;
    await showUnread(instance);
    await showUnread(instance, false);
    expect(recorder.values.map((value) => value.showUnreadIndicator)).toEqual([
      true,
      false,
    ]);
    expect(recorder.last().viewState).toEqual(CLOSED);
  });

  it('is not called for a change that leaves the saved values equal', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    recorder.values.length = 0;
    await changeView(instance, ViewType.MAIN_WINDOW);
    await showUnread(instance, false);
    expect(recorder.values).toEqual([]);
  });

  it('is not called for a change outside the saved fields, such as typing', async () => {
    const recorder = stateRecorder();
    const { instance } = await openChat({
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await pause();
    recorder.values.length = 0;
    await typeText('a draft');
    await act(async () => {
      instance.updateIsMessageLoadingCounter('increase');
    });
    await pause();
    expect(instance.getState().input.rawValue).toBe('a draft');
    expect(instance.state.get().isMessageLoadingCounter).toBe(1);
    // The saved-slice gate also skips transient changes; removing value equality alone has no public effect here.
    expect(recorder.values).toEqual([]);
  });

  it('alone, starts a fresh session and reports each change', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    expect(instance.getState().viewState).toEqual(CLOSED);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(recorder.last().viewState).toEqual(OPEN);
  });

  it('gives a value that restores the session as the next mount’s initialState', async () => {
    const recorder = stateRecorder();
    const first = await mountWith({
      namespace: 'restore-saved-first',
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await changeView(first.instance, ViewType.MAIN_WINDOW);
    await act(() =>
      first.instance.messaging.addMessage(textResponse('Hi', 'r1'))
    );
    expect(recorder.last().hasSentNonWelcomeMessage).toBe(true);
    first.unmount();

    const { instance } = await mountWith({
      namespace: 'restore-saved-next',
      messaging: { skipWelcome: true },
      persistedState: { initialState: recorder.last() },
    });
    expect(instance.getState().viewState).toEqual(OPEN);
    expect(instance.getState().hasSentNonWelcomeMessage).toBe(true);
    expect(Object.keys(instance.state.get())).not.toContain(
      'wasLoadedFromBrowser'
    );
  });
});

// @covers config.persistedState state.viewState state.disclaimersAccepted
describe('without persistedState', () => {
  contractSetup();

  const DISCLAIMER = { isOn: true, disclaimerHTML: '<p>Terms</p>' };

  it('reads and writes no browser storage', async () => {
    // In happy-dom, the window's storage getters are the spies that see every
    // use; the prototype spies cover the rest.
    const storageCalls = (
      ['getItem', 'setItem', 'removeItem', 'clear', 'key'] as const
    ).map((method) => vi.spyOn(Storage.prototype, method));
    const storageGetters = (['sessionStorage', 'localStorage'] as const).map(
      (name) => vi.spyOn(window, name, 'get')
    );
    const spies = [...storageCalls, ...storageGetters];
    try {
      const desk = fakeDesk();
      const { instance, unmount } = await mountWith({
        disclaimer: DISCLAIMER,
        serviceDeskFactory: desk.factory,
        serviceDesk: { skipConnectHumanAgentCard: true },
        // onUnmount acts only on a reused chat.
        lifecycle: { reuseInstance: true, onUnmount: 'destroy' },
      });
      await changeView(instance, ViewType.MAIN_WINDOW);
      await acceptDisclaimer(instance);
      await act(() => instance.send('hello'));
      await addConnect(instance);
      await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
      await act(() => desk.callback().agentJoined(DANA));
      expect(instance.state.get().humanAgent.isConnected).toBe(true);
      await act(() => instance.serviceDesk.endConversation());
      await act(() => instance.destroySession());
      unmount();
      await pause();
      spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
  });

  it('starts the next mount fresh: the disclaimer asks again and openChatByDefault decides the view', async () => {
    const first = await mountWith({
      disclaimer: DISCLAIMER,
      messaging: { skipWelcome: true },
    });
    await changeView(first.instance, ViewType.MAIN_WINDOW);
    await acceptDisclaimer(first.instance);
    first.unmount();
    await pause();

    const { instance } = await mountWith({
      disclaimer: DISCLAIMER,
      messaging: { skipWelcome: true },
    });
    expect(instance.getState().viewState).toEqual(CLOSED);
    expect(instance.getState().disclaimersAccepted).toEqual({});

    const next = await mountWith({
      namespace: 'fresh-open-by-default',
      disclaimer: DISCLAIMER,
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    });
    await waitFor(() =>
      expect(next.instance.getState().viewState).toEqual(OPEN)
    );
  });
});
