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
  BusEventHistoryPanelPreOpen,
  BusEventType,
  ChatInstance,
  PanelType,
  PublicConfig,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractCustomElementChat,
  contractSetup,
  handlerErrorLog,
  isHidden,
  isInFlatTree,
  pause,
  recordEvents,
  textResponse,
} from '../helpers/contract';

// Copy the tests set through `strings`, so they find controls by an accessible
// name they own rather than by the chat's default text.
const STRINGS = {
  history_new_chat: 'Contract new chat',
  history_view_chats: 'Contract view chats',
};

const HISTORY_EVENTS = [
  BusEventType.HISTORY_PANEL_NEW_CHAT,
  BusEventType.HISTORY_PANEL_PRE_OPEN,
];

/** Mounts an open chat with history on and the test strings. */
async function mountWithHistory(history: PublicConfig['history'] = {}) {
  return contractChat({
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    history: { isOn: true, ...history },
    strings: STRINGS,
  });
}

function historyPanel(instance: ChatInstance) {
  return instance.customPanels.getPanel(PanelType.HISTORY);
}

/** Records whether the history panel was open each time `historyPanel:pre:open` fired. */
function openWhenPreOpenFired(instance: ChatInstance): boolean[] {
  const seen: boolean[] = [];
  instance.on({
    type: BusEventType.HISTORY_PANEL_PRE_OPEN,
    handler: () => {
      seen.push(instance.state.get().customPanels.history.isOpen);
    },
  });
  return seen;
}

/** Waits for a later turn of the event loop, outside React's `act`. */
function laterTurn(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Cancels every `historyPanel:pre:open`, after an `await`. */
function cancelHistoryOpens(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HISTORY_PANEL_PRE_OPEN,
    handler: async (event: BusEventHistoryPanelPreOpen) => {
      await laterTurn();
      event.cancel = true;
    },
  });
}

/** Writes a span into the history panel's writeable element. */
function writeHistoryContent(instance: ChatInstance): HTMLElement {
  const span = document.createElement('span');
  span.textContent = 'Contract history content';
  instance.writeableElements.historyPanelElement.append(span);
  return span;
}

// @covers state.customPanels.history.isMobile config.history
describe('history panel layout state', () => {
  contractSetup();

  // `ChatContainer` floats, and a floating chat always takes the history
  // panel's mobile layout.
  it('reports isMobile in a ChatContainer chat with history on', async () => {
    const { instance } = await mountWithHistory();
    expect(instance.state.get().customPanels.history).toEqual({
      isOpen: false,
      isMobile: true,
    });
  });

  it('reports isMobile in a ChatContainer chat with history off too', async () => {
    const { instance } = await contractChat({ openChatByDefault: true });
    expect(instance.state.get().customPanels.history.isMobile).toBe(true);
  });
});

// @covers config.history config.history.showMobileMenu event.history:newChat
// @covers event.historyPanel:pre:open state.customPanels.history.isMobile
describe('mobile history menu', () => {
  contractSetup();

  it('offers new chat and view chats in the header menu by default', async () => {
    await mountWithHistory();
    expect(allByRole('menuitem', STRINGS.history_new_chat)).toHaveLength(1);
    expect(allByRole('menuitem', STRINGS.history_view_chats)).toHaveLength(1);
  });

  it('offers neither with showMobileMenu false', async () => {
    await mountWithHistory({ showMobileMenu: false });
    expect(allByRole('menuitem', STRINGS.history_new_chat)).toHaveLength(0);
    expect(allByRole('menuitem', STRINGS.history_view_chats)).toHaveLength(0);
  });

  it('offers neither with history off', async () => {
    await contractChat({ openChatByDefault: true, strings: STRINGS });
    expect(allByRole('menuitem', STRINGS.history_new_chat)).toHaveLength(0);
    expect(allByRole('menuitem', STRINGS.history_view_chats)).toHaveLength(0);
  });

  it('fires history:newChat from new chat, and opens nothing', async () => {
    const { instance } = await mountWithHistory();
    const events = recordEvents(instance, HISTORY_EVENTS);
    await click(byRole('menuitem', STRINGS.history_new_chat));
    expect(events.events).toEqual([
      { type: BusEventType.HISTORY_PANEL_NEW_CHAT },
    ]);
    // A short wait to show the panel doesn't open.
    await pause();
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  it('leaves the conversation alone on new chat', async () => {
    const { instance } = await mountWithHistory();
    const events = recordEvents(instance, [
      BusEventType.PRE_RESTART_CONVERSATION,
      BusEventType.RESTART_CONVERSATION,
    ]);
    await act(() =>
      instance.messaging.addMessage(textResponse('Hello', 'r-history'))
    );
    await click(byRole('menuitem', STRINGS.history_new_chat));
    // A short wait to show no restart follows.
    await pause();
    expect(instance.state.get().messages.map((message) => message.id)).toEqual([
      'r-history',
    ]);
    expect(events.types()).toEqual([]);
  });

  it('fires historyPanel:pre:open from view chats, then opens the history panel', async () => {
    const { instance } = await mountWithHistory();
    const events = recordEvents(instance, HISTORY_EVENTS);
    await click(byRole('menuitem', STRINGS.history_view_chats));
    expect(events.events).toEqual([
      { type: BusEventType.HISTORY_PANEL_PRE_OPEN },
    ]);
    await waitFor(() =>
      expect(instance.state.get().customPanels.history).toEqual({
        isOpen: true,
        isMobile: true,
      })
    );
  });

  it('keeps the history panel closed when a historyPanel:pre:open handler cancels view chats', async () => {
    const { instance } = await mountWithHistory();
    cancelHistoryOpens(instance);
    const events = recordEvents(instance, HISTORY_EVENTS);
    await click(byRole('menuitem', STRINGS.history_view_chats));
    await waitFor(() =>
      expect(events.types()).toEqual([BusEventType.HISTORY_PANEL_PRE_OPEN])
    );
    // A short wait, past the handler's own, to show the panel stays closed.
    await pause(50);
    expect(instance.state.get().customPanels.history).toEqual({
      isOpen: false,
      isMobile: true,
    });
  });

  describe('with a throwing historyPanel:pre:open handler', () => {
    const handlerErrors = handlerErrorLog();

    it('logs the error once and keeps the history panel closed', async () => {
      const { instance } = await mountWithHistory();
      handlerErrors.watch();
      const error = new Error('pre:open handler failed');
      instance.on({
        type: BusEventType.HISTORY_PANEL_PRE_OPEN,
        handler: () => {
          throw error;
        },
      });
      await click(byRole('menuitem', STRINGS.history_view_chats));
      await handlerErrors.expectLogged(
        BusEventType.HISTORY_PANEL_PRE_OPEN,
        error
      );
      expect(
        vi.mocked(console.error).mock.calls.filter((call) => call[1] === error)
      ).toHaveLength(1);
      expect(instance.state.get().customPanels.history.isOpen).toBe(false);
    });
  });
});

// @covers event.historyPanel:pre:open instance.customPanels.getPanel().open
// @covers instance.customPanels.getPanel().close state.customPanels.history.isOpen
describe('history panel through customPanels', () => {
  contractSetup();

  it('fires historyPanel:pre:open before getPanel(HISTORY) opens it, and nothing when it closes', async () => {
    const { instance } = await mountWithHistory();
    const openWhenFired = openWhenPreOpenFired(instance);
    const events = recordEvents(instance, HISTORY_EVENTS);
    await act(() => historyPanel(instance).open());
    expect(openWhenFired).toEqual([false]);
    expect(instance.state.get().customPanels.history.isOpen).toBe(true);
    await act(() => historyPanel(instance).close());
    // A short wait to show the close fires nothing.
    await pause();
    expect(events.types()).toEqual([BusEventType.HISTORY_PANEL_PRE_OPEN]);
  });

  it('fires nothing and changes nothing when the panel is already open', async () => {
    const { instance } = await mountWithHistory();
    await act(() => historyPanel(instance).open());
    expect(instance.state.get().customPanels.history.isOpen).toBe(true);
    const events = recordEvents(instance, HISTORY_EVENTS);
    const before = instance.state.get();
    await act(async () => {
      await expect(historyPanel(instance).open()).resolves.toBeUndefined();
    });
    // A short wait to show nothing fires and nothing changes.
    await pause();
    expect(events.types()).toEqual([]);
    expect(instance.state.get()).toBe(before);
  });

  it('keeps the panel closed and resolves open when a historyPanel:pre:open handler cancels after an await', async () => {
    const { instance } = await mountWithHistory();
    cancelHistoryOpens(instance);
    await act(async () => {
      await expect(historyPanel(instance).open()).resolves.toBeUndefined();
    });
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  it('keeps the panel closed when close runs while a historyPanel:pre:open handler waits', async () => {
    const { instance } = await mountWithHistory();
    let release: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    instance.on({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: () => held,
    });
    await act(async () => {
      const opening = historyPanel(instance).open();
      await historyPanel(instance).close();
      release();
      await expect(opening).resolves.toBeUndefined();
    });
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  it('lets the newer of two opens decide when the first waits on its historyPanel:pre:open handler', async () => {
    const { instance } = await mountWithHistory();
    let release: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    instance.on({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: (event: BusEventHistoryPanelPreOpen) => {
        calls += 1;
        if (calls === 1) {
          return held;
        }
        // The newer open is canceled, so the panel stays closed only if the
        // first, older open is dropped.
        event.cancel = true;
        return undefined;
      },
    });
    await act(async () => {
      const first = historyPanel(instance).open();
      const second = historyPanel(instance).open();
      release();
      await expect(first).resolves.toBeUndefined();
      await expect(second).resolves.toBeUndefined();
    });
    expect(calls).toBe(2);
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  it('keeps the panel closed when history turns off while a historyPanel:pre:open handler waits', async () => {
    const chat = await mountWithHistory();
    const { instance } = chat;
    let release: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    instance.on({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: () => held,
    });
    let opening: Promise<void>;
    await act(async () => {
      opening = historyPanel(instance).open();
      await laterTurn();
    });
    await chat.rerender({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      history: { isOn: false },
      strings: STRINGS,
    });
    release();
    await act(async () => {
      await expect(opening).resolves.toBeUndefined();
    });
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  it('rejects open with the value a historyPanel:pre:open handler rejects with, and keeps the panel closed', async () => {
    const { instance } = await mountWithHistory();
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const error = new Error('pre:open handler failed');
    instance.on({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: () => Promise.reject(error),
    });
    await act(async () => {
      await expect(historyPanel(instance).open()).rejects.toBe(error);
    });
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining(`"${BusEventType.HISTORY_PANEL_PRE_OPEN}"`),
      error
    );
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  it('gates the desktop sidebar open the same way', async () => {
    // happy-dom lays nothing out, so give the chat a desktop width.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1200);
    const { instance } = await contractCustomElementChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      history: { isOn: true, startClosed: true },
      strings: STRINGS,
    });
    expect(instance.state.get().customPanels.history).toEqual({
      isOpen: false,
      isMobile: false,
    });
    const openWhenFired = openWhenPreOpenFired(instance);
    const cancel = (event: BusEventHistoryPanelPreOpen) => {
      event.cancel = true;
    };
    instance.on({ type: BusEventType.HISTORY_PANEL_PRE_OPEN, handler: cancel });
    await act(() => historyPanel(instance).open());
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);

    instance.off({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: cancel,
    });
    await act(() => historyPanel(instance).open());
    expect(openWhenFired).toEqual([false, false]);
    expect(instance.state.get().customPanels.history).toEqual({
      isOpen: true,
      isMobile: false,
    });
  });

  it('changes nothing and fires nothing with history off', async () => {
    const { instance } = await contractChat({ openChatByDefault: true });
    const events = recordEvents(instance, HISTORY_EVENTS);
    const content = writeHistoryContent(instance);
    const before = instance.state.get();
    await act(() => historyPanel(instance).open());
    // A short wait to show nothing changes and the content stays out of view.
    await pause(300);
    expect(instance.state.get()).toEqual(before);
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
    expect(isInFlatTree(content)).toBe(false);
    expect(events.types()).toEqual([]);
  });
});

// @covers writeable-element.historyPanelElement instance.customPanels.getPanel().open
// @covers instance.customPanels.getPanel().close config.history
describe('historyPanelElement', () => {
  contractSetup();

  it('is hidden while the mobile history panel is closed', async () => {
    const { instance } = await mountWithHistory();
    const content = writeHistoryContent(instance);
    // A short wait to show it stays hidden.
    await pause();
    expect(isHidden(content)).toBe(true);
  });

  it('shows while the history panel is open, and hides again once it closes', async () => {
    const { instance } = await mountWithHistory();
    const content = writeHistoryContent(instance);
    await act(() => historyPanel(instance).open());
    await waitFor(() => expect(isHidden(content)).toBe(false));

    await act(() => historyPanel(instance).close());
    await waitFor(() => expect(isHidden(content)).toBe(true));
  });

  it('shows once view chats opens the history panel', async () => {
    const { instance } = await mountWithHistory();
    const content = writeHistoryContent(instance);
    await click(byRole('menuitem', STRINGS.history_view_chats));
    await waitFor(() => expect(isHidden(content)).toBe(false));
  });
});
