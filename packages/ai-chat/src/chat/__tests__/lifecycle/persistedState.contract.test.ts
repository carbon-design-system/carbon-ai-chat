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
  readCarbonChatSession,
} from '../../../aiChatEntry';
import {
  changeView,
  contractChat,
  contractSetup,
  fakeBackend,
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

const ALL_CLOSED = { launcher: false, mainWindow: false };

/** A whole value that boots as given: the launcher fields start false. */
function fullValue(viewState: PersistableState['viewState']): PersistableState {
  return {
    viewState,
    showUnreadIndicator: false,
    launcherIsExpanded: false,
    launcherShouldStartCallToActionCounterIfEnabled: false,
    hasSentNonWelcomeMessage: false,
    disclaimersAccepted: {},
    homeScreenState: { isHomeScreenOpen: false, showBackToAssistant: false },
    humanAgentState: {
      isConnected: false,
      isSuspended: false,
      responseUserProfiles: {},
      responseUserProfile: null,
    },
  };
}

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

/** Leaves a saved session with the main window open, from a default chat. */
async function saveOpenSession() {
  const first = await mountWith({ messaging: { skipWelcome: true } });
  await changeView(first.instance, ViewType.MAIN_WINDOW);
  first.unmount();
  expect(readCarbonChatSession().viewState).toEqual(OPEN);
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

  it('ignores a session saved in sessionStorage, and leaves it as it was', async () => {
    await saveOpenSession();
    const saved = readCarbonChatSession();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: { viewState: CLOSED },
      },
    });
    expect(instance.getState().viewState).toEqual(CLOSED);
    await changeView(instance, ViewType.MAIN_WINDOW);
    await changeView(instance, ViewType.LAUNCHER);
    await showUnread(instance);
    expect(readCarbonChatSession()).toEqual(saved);
  });
});

// @covers config.openChatByDefault config.lifecycle.releaseGraceMs state.viewState
describe('a session restored from sessionStorage', () => {
  contractSetup();

  it('keeps its saved view over openChatByDefault', async () => {
    const first = await mountWith({
      lifecycle: { releaseGraceMs: 0 },
      messaging: { skipWelcome: true },
    });
    expect(readCarbonChatSession().viewState).toEqual(CLOSED);
    first.unmount();
    await pause();
    const { instance, backend } = await mountWith({
      openChatByDefault: true,
      lifecycle: { releaseGraceMs: 0 },
    });
    await pause();
    expect(instance.state.get().viewState).toEqual(CLOSED);
    expect(backend.requests).toHaveLength(0);
  });
});

// @covers config.persistedState config.persistedState.onStateChange
// @covers state.viewState state.showUnreadIndicator state.hasSentNonWelcomeMessage
// @covers state.input.rawValue
describe('persistedState.onStateChange', () => {
  contractSetup();

  // MAIN-NOTES M79: compare values while retaining real initial view transitions.
  it('reports the whole state once after the first view change when it gets no initialState', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(CLOSED);
    expect(recorder.values.map((value) => value.viewState)).toEqual([CLOSED]);
    expect(Object.keys(recorder.last()).sort()).toEqual(PERSISTABLE_KEYS);
  });

  // @covers config.openChatByDefault
  it('reports once after the first view change when openChatByDefault opens the main window', async () => {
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
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: fullValue(ALL_CLOSED),
        onStateChange: recorder.onStateChange,
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(ALL_CLOSED);
    expect(recorder.values).toEqual([]);
  });

  it('is not called at mount when a whole value with the main window open boots as given', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: fullValue(OPEN),
        onStateChange: recorder.onStateChange,
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(OPEN);
    expect(recorder.values).toEqual([]);
  });

  it('reports the whole state once at mount when the initialState it gets is partial', async () => {
    const recorder = stateRecorder();
    await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: { viewState: OPEN },
        onStateChange: recorder.onStateChange,
      },
    });
    await pause();
    expect(recorder.values).toHaveLength(1);
    expect(Object.keys(recorder.last()).sort()).toEqual(PERSISTABLE_KEYS);
    expect(recorder.last().viewState).toEqual(OPEN);
  });

  it('holds a change made before the first view change settles, and reports it then', async () => {
    const recorder = stateRecorder();
    let heldDuringBeforeRender: number;
    await contractChat({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
      onBeforeRender: async (instance: ChatInstance) => {
        await instance.messaging.addMessage(textResponse('Early', 'early'));
        heldDuringBeforeRender = recorder.values.length;
      },
    });
    await pause();
    expect(heldDuringBeforeRender).toBe(0);
    expect(recorder.values).toHaveLength(1);
    expect(recorder.last().hasSentNonWelcomeMessage).toBe(true);
    expect(recorder.last().viewState).toEqual(CLOSED);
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
    expect(recorder.values.map((value) => value.viewState)).toEqual([
      ALL_CLOSED,
    ]);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(recorder.values.map((value) => value.viewState)).toEqual([
      ALL_CLOSED,
      OPEN,
    ]);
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

  it('alone, starts a fresh session: a saved session is neither read nor written', async () => {
    await saveOpenSession();
    const saved = readCarbonChatSession();
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    expect(instance.getState().viewState).toEqual(CLOSED);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(recorder.last().viewState).toEqual(OPEN);
    expect(readCarbonChatSession()).toEqual(saved);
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
