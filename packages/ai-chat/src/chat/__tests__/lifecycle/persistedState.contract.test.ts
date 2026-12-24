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
  PersistableState,
  ViewType,
  readCarbonChatSession,
} from '../../../aiChatEntry.js';
import {
  EventRecorder,
  changeView,
  contractChat,
  contractSetup,
  fakeBackend,
  openChat,
  pause,
  recordEvents,
  textResponse,
  typeText,
} from '../helpers/contract/index.js';

const CLOSED = { mainWindow: false };
const OPEN = { mainWindow: true };

/** Every field of `PersistableState`, in a stable order. */
const PERSISTABLE_KEYS = [
  'disclaimersAccepted',
  'hasSentNonWelcomeMessage',
  'homeScreenState',
  'humanAgentState',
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
async function mountWith(config: Parameters<typeof contractChat>[0]) {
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
// @covers state.homeScreenState.showBackToAssistant
// @covers state.wasLoadedFromBrowser state.viewState
describe('persistedState.initialState', () => {
  contractSetup();

  it('boots the saved fields from it, marked as loaded from the browser', async () => {
    const hostname = window.location.hostname;
    const { instance } = await mountWith({
      persistedState: {
        initialState: {
          viewState: CLOSED,
          hasSentNonWelcomeMessage: true,
          disclaimersAccepted: { [hostname]: true },
          homeScreenState: {
            isHomeScreenOpen: true,
            showBackToAssistant: true,
          },
        } as PersistableState,
      },
    });
    const state = instance.getState();
    expect(state.viewState).toEqual(CLOSED);
    expect(state.hasSentNonWelcomeMessage).toBe(true);
    expect(state.disclaimersAccepted).toEqual({ [hostname]: true });
    expect(state.homeScreenState).toEqual({
      isHomeScreenOpen: true,
      showBackToAssistant: true,
    });
    expect(state.wasLoadedFromBrowser).toBe(true);
  });

  // 1.x saved two closed views: the minimize button left `launcher` true, and
  // changeView({ mainWindow: false }) left it false.
  it.each([
    ['closed', { launcher: true, mainWindow: false }, CLOSED, OPEN],
    ['all closed', { launcher: false, mainWindow: false }, CLOSED, OPEN],
    ['open', { launcher: false, mainWindow: true }, OPEN, CLOSED],
    [
      'open with the launcher',
      { launcher: true, mainWindow: true },
      OPEN,
      CLOSED,
    ],
  ])(
    'boots a 1.x session saved %s where it was, and drops its launcher fields',
    async (_title, saved, restored, next) => {
      const recorder = stateRecorder();
      let events: EventRecorder;
      const { instance } = await mountWith({
        messaging: { skipWelcome: true },
        onBeforeRender: (handed) => {
          events = recordEvents(handed, [
            BusEventType.VIEW_PRE_CHANGE,
            BusEventType.VIEW_CHANGE,
          ]);
        },
        persistedState: {
          initialState: {
            viewState: saved,
            showUnreadIndicator: true,
            launcherIsExpanded: true,
            launcherShouldStartCallToActionCounterIfEnabled: true,
          } as unknown as PersistableState,
          onStateChange: recorder.onStateChange,
        },
      });
      const state = instance.getState();
      expect(state.viewState).toEqual(restored);
      expect(state).not.toHaveProperty('showUnreadIndicator');
      expect(state).not.toHaveProperty('launcherIsExpanded');
      expect(state).not.toHaveProperty(
        'launcherShouldStartCallToActionCounterIfEnabled'
      );
      const viewsSeen = () =>
        (events.events as BusEventViewChange[]).map((event) => [
          event.type,
          event.oldViewState,
          event.newViewState,
        ]);
      expect(viewsSeen()).toEqual([
        [BusEventType.VIEW_PRE_CHANGE, CLOSED, restored],
        [BusEventType.VIEW_CHANGE, CLOSED, restored],
      ]);
      events.clear();
      await changeView(instance, next);
      expect(viewsSeen()).toEqual([
        [BusEventType.VIEW_PRE_CHANGE, restored, next],
        [BusEventType.VIEW_CHANGE, restored, next],
      ]);
      await waitFor(() => expect(recorder.last()?.viewState).toEqual(next));
      expect(Object.keys(recorder.last()).sort()).toEqual(PERSISTABLE_KEYS);
    }
  );

  it('opens the main window at load when its view has it open, and sends the welcome', async () => {
    const { instance, backend } = await mountWith({
      persistedState: {
        initialState: { viewState: OPEN } as PersistableState,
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
        initialState: { viewState: CLOSED } as PersistableState,
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(CLOSED);
    expect(backend.requests).toHaveLength(0);
  });

  it('sends the welcome on open even when it says a message was sent', async () => {
    const { instance, backend } = await mountWith({
      persistedState: {
        initialState: {
          viewState: CLOSED,
          hasSentNonWelcomeMessage: true,
        } as PersistableState,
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
        initialState: { viewState: CLOSED } as PersistableState,
      },
    });
    expect(instance.getState().viewState).toEqual(CLOSED);
    await changeView(instance, ViewType.MAIN_WINDOW);
    await changeView(instance, { mainWindow: false });
    expect(readCarbonChatSession()).toEqual(saved);
  });
});

// @covers config.persistedState config.persistedState.onStateChange
// @covers state.viewState state.hasSentNonWelcomeMessage
// @covers state.wasLoadedFromBrowser state.input.rawValue
describe('persistedState.onStateChange', () => {
  contractSetup();

  // MAIN-NOTES M79: loading still fires the view events, but the saved values stay equal.
  it('is not called at mount when the chat starts closed', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(CLOSED);
    expect(recorder.values).toEqual([]);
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

  it('is not called at mount when a restored closed view stays closed', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: {
        initialState: { viewState: CLOSED } as PersistableState,
        onStateChange: recorder.onStateChange,
      },
    });
    await pause();
    expect(instance.getState().viewState).toEqual(CLOSED);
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
    await changeView(instance, ViewType.MAIN_WINDOW);
    await changeView(instance, { mainWindow: false });
    expect(recorder.values.map((value) => value.viewState)).toEqual([
      OPEN,
      CLOSED,
    ]);
  });

  it('is not called for a change that leaves the saved values equal', async () => {
    const recorder = stateRecorder();
    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    recorder.values.length = 0;
    // The change still runs, and saves the view it started from.
    instance.once({
      type: BusEventType.VIEW_PRE_CHANGE,
      handler: (event: BusEventViewPreChange) => {
        event.newViewState = { ...OPEN };
      },
    });
    const events = recordEvents(instance, [BusEventType.VIEW_CHANGE]);
    await changeView(instance, CLOSED);
    expect(events.types()).toEqual([BusEventType.VIEW_CHANGE]);
    expect(instance.getState().viewState).toEqual(OPEN);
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
    expect(instance.getState().wasLoadedFromBrowser).toBe(false);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(recorder.last().viewState).toEqual(OPEN);
    expect(readCarbonChatSession()).toEqual(saved);
  });

  it('gives a value that restores the session as the next mount’s initialState', async () => {
    const recorder = stateRecorder();
    const first = await mountWith({
      persistedState: { onStateChange: recorder.onStateChange },
    });
    await changeView(first.instance, ViewType.MAIN_WINDOW);
    await act(() =>
      first.instance.messaging.addMessage(textResponse('Hi', 'r1'))
    );
    expect(recorder.last().hasSentNonWelcomeMessage).toBe(true);
    first.unmount();

    const { instance } = await mountWith({
      messaging: { skipWelcome: true },
      persistedState: { initialState: recorder.last() },
    });
    expect(instance.getState().viewState).toEqual(OPEN);
    expect(instance.getState().hasSentNonWelcomeMessage).toBe(true);
    expect(instance.getState().wasLoadedFromBrowser).toBe(true);
  });
});
