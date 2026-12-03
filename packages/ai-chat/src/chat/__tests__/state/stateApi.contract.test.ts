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
  ChatInstance,
  PanelType,
  PublicChatState,
  ViewType,
  readCarbonChatSession,
} from '../../../aiChatEntry';
import {
  changeView,
  contractChat,
  contractSetup,
  fakeBackend,
  pause,
  showUnread,
} from '../helpers/contract';

/** A public change with a counter a test can step: the loading counter. */
async function increaseLoading(instance: ChatInstance): Promise<void> {
  await act(async () => {
    instance.updateIsMessageLoadingCounter('increase');
  });
}

// @covers instance.state instance.state.get
describe('state.get', () => {
  contractSetup();

  it('reflects a change made through a public action', async () => {
    const { instance } = await contractChat();
    expect(instance.state.get().showUnreadIndicator).toBe(false);
    await showUnread(instance);
    expect(instance.state.get().showUnreadIndicator).toBe(true);
  });

  // Identity is the documented contract here: "The same object is returned
  // until public state changes" (src/types/instance/ChatInstance.ts:35).
  it('returns the same object until public state changes', async () => {
    const { instance } = await contractChat();
    const first = instance.state.get();
    expect(instance.state.get()).toBe(first);
    // Hiding an indicator that is already hidden changes no public field.
    await showUnread(instance, false);
    expect(instance.state.get()).toBe(first);
    await showUnread(instance);
    expect(instance.state.get()).not.toBe(first);
  });

  it('keeps an older snapshot at its old values after a change', async () => {
    const { instance } = await contractChat();
    const before = instance.state.get();
    await showUnread(instance);
    await increaseLoading(instance);
    expect(before.showUnreadIndicator).toBe(false);
    expect(before.isMessageLoadingCounter).toBe(0);
  });

  it('includes every documented field', async () => {
    const { instance } = await contractChat();
    const documented: (keyof PublicChatState)[] = [
      'wasLoadedFromBrowser',
      'version',
      'viewState',
      'showUnreadIndicator',
      'launcherIsExpanded',
      'launcherShouldStartCallToActionCounterIfEnabled',
      'hasSentNonWelcomeMessage',
      'disclaimersAccepted',
      'homeScreenState',
      'messages',
      'status',
      'humanAgent',
      'isMessageLoadingCounter',
      'isMessageLoadingText',
      'activeResponseId',
      'input',
      'customPanels',
      'workspace',
    ];
    expect(Object.keys(instance.state.get())).toEqual(
      expect.arrayContaining(documented)
    );
    expect(Object.keys(instance.state.get())).not.toContain('humanAgentState');
  });
});

// @covers instance.state.get state.customPanels.history
// @covers state.customPanels.history.isOpen config.history.isOn
// @covers config.history.startClosed
describe('history state', () => {
  contractSetup();

  it('mirrors customPanels.history as the history panel opens and closes', async () => {
    const { instance } = await contractChat({
      history: { isOn: true, startClosed: true },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    const history = () => {
      const state = instance.state.get();
      expect(state.history).toEqual(state.customPanels.history);
      return state.history;
    };
    expect(history().isOpen).toBe(false);
    await act(async () => {
      await instance.customPanels.getPanel(PanelType.HISTORY).open();
    });
    expect(history().isOpen).toBe(true);
    await act(async () => {
      await instance.customPanels.getPanel(PanelType.HISTORY).close();
    });
    expect(history().isOpen).toBe(false);
  });
});

// @covers instance.state instance.state.get
describe('snapshots are immutable', () => {
  contractSetup();

  it('freezes the snapshot and its nested state objects', async () => {
    const { instance } = await contractChat();
    const state = instance.state.get();
    expect(Object.isFrozen(state)).toBe(true);
    expect(Object.isFrozen(state.viewState)).toBe(true);
    expect(Object.isFrozen(state.homeScreenState)).toBe(true);
    expect(Object.isFrozen(state.disclaimersAccepted)).toBe(true);
    expect(Object.isFrozen(state.humanAgent)).toBe(true);
    expect(Object.isFrozen(state.input)).toBe(true);
    expect(Object.isFrozen(state.customPanels)).toBe(true);
    expect(Object.isFrozen(state.customPanels.history)).toBe(true);
    expect(Object.isFrozen(state.workspace)).toBe(true);
  });

  it('rejects a write to a snapshot and keeps its value', async () => {
    const { instance } = await contractChat();
    const state = instance.state.get();
    expect(() => {
      (state as { showUnreadIndicator: boolean }).showUnreadIndicator = true;
    }).toThrow();
    expect(() => {
      (state.viewState as { mainWindow: boolean }).mainWindow = true;
    }).toThrow();
    expect(state.showUnreadIndicator).toBe(false);
    expect(state.viewState.mainWindow).toBe(false);
    expect(instance.state.get().viewState.mainWindow).toBe(false);
  });
});

// @covers instance.state instance.state.subscribe
describe('state.subscribe', () => {
  contractSetup();

  it('calls the listener once, with no arguments, after a public change', async () => {
    const { instance } = await contractChat();
    const listener = vi.fn();
    instance.state.subscribe(listener);
    expect(listener).not.toHaveBeenCalled();
    await showUnread(instance);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith();
  });

  it('lets the listener read the new state through state.get', async () => {
    const { instance } = await contractChat();
    const seen: boolean[] = [];
    instance.state.subscribe(() => {
      seen.push(instance.state.get().showUnreadIndicator);
    });
    await showUnread(instance);
    await showUnread(instance, false);
    expect(seen).toEqual([true, false]);
  });

  it('stops calling the listener after the returned function runs', async () => {
    const { instance } = await contractChat();
    const listener = vi.fn();
    const unsubscribe = instance.state.subscribe(listener);
    await showUnread(instance);
    unsubscribe();
    await showUnread(instance, false);
    await increaseLoading(instance);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('calls every listener once per change', async () => {
    const { instance } = await contractChat();
    const first = vi.fn();
    const second = vi.fn();
    instance.state.subscribe(first);
    instance.state.subscribe(second);
    await showUnread(instance);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('treats the same function subscribed twice as two subscriptions', async () => {
    const { instance } = await contractChat();
    const listener = vi.fn();
    const stopFirst = instance.state.subscribe(listener);
    instance.state.subscribe(listener);
    await showUnread(instance);
    expect(listener).toHaveBeenCalledTimes(2);
    stopFirst();
    // Stopping the same subscription again changes nothing.
    stopFirst();
    await showUnread(instance, false);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  // The JSDoc promises a call "after public state changes"; `main` also skips
  // the call when a change leaves every public field as it was.
  it('does not call the listener when no public field changed', async () => {
    const { instance } = await contractChat();
    const listener = vi.fn();
    instance.state.subscribe(listener);
    // The indicator is already hidden, so hiding it changes no public field.
    await showUnread(instance, false);
    expect(listener).not.toHaveBeenCalled();
  });

  // Not in the JSDoc: `main` logs a listener's error and carries on
  // (MAIN-NOTES M39).
  it('still calls other listeners, and completes the action, when one throws', async () => {
    const { instance } = await contractChat();
    const after = vi.fn();
    instance.state.subscribe(() => {
      throw new Error('listener failed');
    });
    instance.state.subscribe(after);
    await expect(showUnread(instance)).resolves.toBeUndefined();
    expect(after).toHaveBeenCalledTimes(1);
    expect(instance.state.get().showUnreadIndicator).toBe(true);
  });
});

// @covers instance.state instance.state.select
describe('state.select', () => {
  contractSetup();

  it('does not call the listener with the current value', async () => {
    const { instance } = await contractChat();
    const listener = vi.fn();
    instance.state.select((state) => state.showUnreadIndicator, listener);
    expect(listener).not.toHaveBeenCalled();
  });

  it('calls the listener with each changed selected value', async () => {
    const { instance } = await contractChat();
    const values: number[] = [];
    instance.state.select(
      (state) => state.isMessageLoadingCounter,
      (value) => values.push(value)
    );
    await increaseLoading(instance);
    await increaseLoading(instance);
    expect(values).toEqual([1, 2]);
  });

  it('calls the listener once for a changeView that opens the main window', async () => {
    const { instance } = await contractChat();
    const values: boolean[] = [];
    instance.state.select(
      (state) => state.viewState.mainWindow,
      (value) => values.push(value)
    );
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(values).toEqual([true]);
  });

  it('does not call the listener when another public field changes', async () => {
    const { instance } = await contractChat();
    const listener = vi.fn();
    instance.state.select((state) => state.showUnreadIndicator, listener);
    await increaseLoading(instance);
    expect(listener).not.toHaveBeenCalled();
  });

  // The default comparison is `Object.is`, so a selector that builds a new
  // object fires on every public change, even with equal contents.
  it('compares with Object.is by default', async () => {
    const { instance } = await contractChat();
    const values: unknown[] = [];
    instance.state.select(
      (state) => ({ counter: state.isMessageLoadingCounter }),
      (value) => values.push(value)
    );
    await showUnread(instance);
    expect(values).toEqual([{ counter: 0 }]);
  });

  it('compares with isEqual when one is given', async () => {
    const { instance } = await contractChat();
    const values: number[] = [];
    instance.state.select(
      (state) => state.isMessageLoadingCounter,
      (value) => values.push(value),
      {
        isEqual: (left, right) =>
          Math.floor(left / 2) === Math.floor(right / 2),
      }
    );
    await increaseLoading(instance);
    expect(values).toEqual([]);
    await increaseLoading(instance);
    expect(values).toEqual([2]);
    await increaseLoading(instance);
    expect(values).toEqual([2]);
  });

  it('stops calling the listener after the returned function runs', async () => {
    const { instance } = await contractChat();
    const values: number[] = [];
    const unsubscribe = instance.state.select(
      (state) => state.isMessageLoadingCounter,
      (value) => values.push(value)
    );
    await increaseLoading(instance);
    unsubscribe();
    await increaseLoading(instance);
    expect(values).toEqual([1]);
  });

  // Not in the JSDoc (MAIN-NOTES M39): when the selector throws on a change,
  // `main` logs the error, skips that change, and keeps the selection.
  it('skips a change where the selector throws, and keeps selecting', async () => {
    const { instance } = await contractChat();
    const values: number[] = [];
    instance.state.select(
      (state) => {
        if (state.isMessageLoadingCounter === 1) {
          throw new Error('selector failed');
        }
        return state.isMessageLoadingCounter;
      },
      (value) => values.push(value)
    );
    await expect(increaseLoading(instance)).resolves.toBeUndefined();
    await increaseLoading(instance);
    expect(values).toEqual([2]);
  });
});

// @covers export.aiChatEntry.readCarbonChatSession
describe('readCarbonChatSession', () => {
  contractSetup();

  it('returns null before a chat saves a session, then the latest saved view and indicator', async () => {
    expect(readCarbonChatSession()).toBeNull();
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(readCarbonChatSession().viewState).toEqual({
      launcher: false,
      mainWindow: true,
    });
    await changeView(instance, ViewType.LAUNCHER);
    await showUnread(instance);
    const session = readCarbonChatSession();
    expect(session.viewState).toEqual({ launcher: true, mainWindow: false });
    expect(session.showUnreadIndicator).toBe(true);
  });
});

/** Opens the main window and waits until loading ends and the input has focus. */
async function openAndLoad(instance: ChatInstance): Promise<void> {
  await changeView(instance, ViewType.MAIN_WINDOW);
  await waitFor(() => {
    const state = instance.state.get();
    expect(state.status).toBe('ready');
    expect(state.input.focused).toBe(true);
  });
  // A short wait lets any change still on its way land first.
  await pause();
}

/**
 * Each change a `state.subscribe` listener sees from now on, as the state
 * before it and the state `state.get` reads in the listener.
 */
function recordChanges(instance: ChatInstance) {
  let previous = instance.state.get();
  let changes: { before: PublicChatState; after: PublicChatState }[] = [];
  instance.state.subscribe(() => {
    const after = instance.state.get();
    changes.push({ before: previous, after });
    previous = after;
  });
  return {
    changes: () => changes,
    clear: () => {
      changes = [];
    },
  };
}

/** The values a field takes across a run of states, without repeats. */
function steps<T>(
  states: PublicChatState[],
  read: (state: PublicChatState) => T
): T[] {
  return states
    .map(read)
    .filter((value, index, all) => index === 0 || value !== all[index - 1]);
}

/** The top-level fields one change changed. */
function changedFields({
  before,
  after,
}: {
  before: PublicChatState;
  after: PublicChatState;
}): string[] {
  return Object.keys(after).filter(
    (key) =>
      JSON.stringify(before[key as keyof PublicChatState]) !==
      JSON.stringify(after[key as keyof PublicChatState])
  );
}

// @covers instance.state.subscribe instance.state.get
describe('state.subscribe notifications', () => {
  contractSetup();

  // @covers state.viewState
  it('notifies once for a close and once for a reopen, from the old view to the new one', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    await openAndLoad(instance);
    const recorder = recordChanges(instance);

    await changeView(instance, ViewType.LAUNCHER);
    // A short wait proves no second notification follows.
    await pause();
    const [closed, ...afterClose] = recorder.changes();
    expect(afterClose).toEqual([]);
    expect(closed.before.viewState).toEqual({
      launcher: false,
      mainWindow: true,
    });
    expect(closed.after.viewState).toEqual({
      launcher: true,
      mainWindow: false,
    });
    recorder.clear();

    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause();
    const [reopened, ...afterReopen] = recorder.changes();
    expect(afterReopen).toEqual([]);
    expect(reopened.before.viewState).toEqual({
      launcher: true,
      mainWindow: false,
    });
    expect(reopened.after.viewState).toEqual({
      launcher: false,
      mainWindow: true,
    });
  });

  // A first open also starts loading, which changes status and messages (the
  // welcome request), and the input takes focus. Each of those is its own
  // notification after the view change's.
  // @covers state.viewState state.status state.messages state.input.focused
  it('notifies first for the view change on a first open, then for each change the loading and the input make', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      messaging: { customSendMessage: backend.customSendMessage },
    });
    const recorder = recordChanges(instance);

    await openAndLoad(instance);
    const changes = recorder.changes();

    const [opened] = changes;
    expect(opened.before.viewState.mainWindow).toBe(false);
    expect(opened.after.viewState.mainWindow).toBe(true);
    expect({
      ...opened.after,
      viewState: opened.before.viewState,
    }).toEqual(opened.before);

    const values = <T>(read: (state: PublicChatState) => T) =>
      steps([changes[0].before, ...changes.map(({ after }) => after)], read);
    expect(values((state) => state.status)).toEqual([
      'ready',
      'loading',
      'ready',
    ]);
    expect(values((state) => state.input.focused)).toEqual([false, true]);
    expect(
      changes[changes.length - 1].after.messages.map(({ id }) => id)
    ).toEqual([backend.requests[0].request.id]);

    expect(new Set(changes.flatMap(changedFields))).toEqual(
      new Set(['viewState', 'status', 'messages', 'input'])
    );
  });

  // `input.focused` toggles in the same dispatch pass as the focus event, so
  // a listener sees one change per focus or blur.
  // @covers state.input.focused
  it('notifies once per input focus and once per blur', async () => {
    const { instance } = await contractChat();
    const editor = await instance.input.getEditor();
    const recorder = recordChanges(instance);
    const transitions = () =>
      recorder
        .changes()
        .map(
          ({ before, after }) =>
            `${before.input.focused}->${after.input.focused}`
        );
    await act(async () => {
      editor.commands.focus();
    });
    await waitFor(() => expect(transitions()).toEqual(['false->true']));
    // A short wait proves no second notification follows the transition.
    await pause();
    expect(transitions()).toEqual(['false->true']);
    recorder.clear();

    await act(async () => {
      editor.commands.blur();
    });
    await waitFor(() => expect(transitions()).toEqual(['true->false']));
    // A short wait proves no second notification follows the transition.
    await pause();
    expect(transitions()).toEqual(['true->false']);
  });
});
