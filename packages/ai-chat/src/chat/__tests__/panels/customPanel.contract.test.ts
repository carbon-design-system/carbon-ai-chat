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
  BusEventCustomPanelPreClose,
  BusEventCustomPanelPreOpen,
  BusEventType,
  ChatInstance,
  CustomPanelOpenOptions,
  PageObjectId,
  PanelType,
  ViewType,
} from '../../../aiChatEntry';
import { controlTimeouts } from '../../../sdk/__tests__/helpers/lifecycleControl';
import {
  EventRecorder,
  advance,
  allByRole,
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
  deferred,
  getByTestId,
  isHidden,
  isShownWithin,
  pause,
  recordEvents,
} from '../helpers/contract';

// Copy the tests set through `strings`, so they find controls by an accessible
// name they own rather than by the chat's default text.
const STRINGS = {
  aria_customPanel: 'Contract panel',
  general_returnToAssistant: 'Contract back',
};

const PANEL_EVENTS = [
  BusEventType.CUSTOM_PANEL_PRE_OPEN,
  BusEventType.CUSTOM_PANEL_OPEN,
  BusEventType.CUSTOM_PANEL_PRE_CLOSE,
  BusEventType.CUSTOM_PANEL_CLOSE,
];

const OPEN_EVENTS = [
  BusEventType.CUSTOM_PANEL_PRE_OPEN,
  BusEventType.CUSTOM_PANEL_OPEN,
];

const CLOSE_EVENTS = [
  BusEventType.CUSTOM_PANEL_PRE_CLOSE,
  BusEventType.CUSTOM_PANEL_CLOSE,
];

/** Mounts an open chat with the test strings. */
async function mountOpen() {
  return contractChat({ openChatByDefault: true, strings: STRINGS });
}

/** Opens a panel the way a host would, and waits for the call. */
async function openPanel(
  instance: ChatInstance,
  options?: CustomPanelOpenOptions,
  type?: PanelType
): Promise<void> {
  await act(async () => {
    await instance.customPanels.getPanel(type).open(options);
  });
}

/** Closes a panel the way a host would, and waits for the call. */
async function closePanel(
  instance: ChatInstance,
  type?: PanelType
): Promise<void> {
  await act(async () => {
    await instance.customPanels.getPanel(type).close();
  });
}

/**
 * Waits until the recorder has seen this event. The default panel fires its
 * events as it draws, after `open` and `close` have resolved.
 */
async function waitForEvent(
  events: EventRecorder,
  type: BusEventType
): Promise<void> {
  await waitFor(() => expect(events.types()).toContain(type));
}

/** Writes a span into the custom panel's writeable element. */
function writePanelContent(instance: ChatInstance): HTMLElement {
  const span = document.createElement('span');
  span.textContent = 'Contract panel content';
  instance.writeableElements.customPanelElement.append(span);
  return span;
}

// @covers instance.customPanels instance.customPanels.getPanel
// @covers instance.customPanels.getPanel().open state.customPanels.default
// @covers state.customPanels.default.isOpen state.customPanels.workspace.isOpen
describe('customPanels.getPanel', () => {
  contractSetup();

  it('controls the default panel with no argument', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(instance.state.get().customPanels.workspace.isOpen).toBe(false);
  });

  it('controls the default panel for PanelType.DEFAULT', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, undefined, PanelType.DEFAULT);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(instance.state.get().customPanels.workspace.isOpen).toBe(false);
  });

  it('falls back to the default panel for a type it does not know', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, undefined, 'contract-unknown' as PanelType);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(instance.state.get().customPanels.workspace.isOpen).toBe(false);
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });
});

// @covers instance.customPanels.getPanel().hostElement
describe('custom panel hostElement', () => {
  contractSetup();

  it.each([PanelType.DEFAULT, PanelType.WORKSPACE, PanelType.HISTORY])(
    'is undefined for the %s panel, closed or open',
    async (type) => {
      const { instance } = await mountOpen();
      expect(instance.customPanels.getPanel(type).hostElement).toBeUndefined();
      await openPanel(instance, undefined, type);
      expect(instance.customPanels.getPanel(type).hostElement).toBeUndefined();
    }
  );
});

// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers state.customPanels state.customPanels.default state.customPanels.default.isOpen
describe('default custom panel state', () => {
  contractSetup();

  it('starts closed', async () => {
    const { instance } = await mountOpen();
    expect(instance.state.get().customPanels.default).toEqual({
      isOpen: false,
    });
  });

  it('turns isOpen true on open and false on close', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance);
    expect(instance.state.get().customPanels.default).toEqual({
      isOpen: true,
    });
    await closePanel(instance);
    expect(instance.state.get().customPanels.default).toEqual({
      isOpen: false,
    });
  });

  it('opens while the chat window is closed', async () => {
    const { instance } = await contractChat({ strings: STRINGS });
    await openPanel(instance);
    expect(instance.state.get().viewState.mainWindow).toBe(false);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
  });

  it('stays open when the chat window closes and opens again', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance);
    await changeView(instance, ViewType.LAUNCHER);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
  });
});

// @covers event.customPanel:pre:open event.customPanel:open
// @covers event.customPanel:pre:close event.customPanel:close
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
describe('default custom panel events', () => {
  contractSetup();

  it('fires pre:open then open on open, and pre:close then close on close', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    expect(events.types()).toEqual(OPEN_EVENTS);

    await closePanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    expect(events.types()).toEqual([...OPEN_EVENTS, ...CLOSE_EVENTS]);
  });

  it('fires each event with its type and no data', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    await closePanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    expect(events.events).toEqual(
      [...OPEN_EVENTS, ...CLOSE_EVENTS].map((type) => ({ type }))
    );
  });

  it('runs pre:open while the panel is closed and pre:close while it is open; the post events see the change', async () => {
    const { instance } = await mountOpen();
    const seen: string[] = [];
    instance.on(
      PANEL_EVENTS.map((type) => ({
        type,
        handler: () => {
          seen.push(
            `${type} ${instance.state.get().customPanels.default.isOpen}`
          );
        },
      }))
    );
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    await closePanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    expect(seen).toEqual([
      'customPanel:pre:open false',
      'customPanel:open true',
      'customPanel:pre:close true',
      'customPanel:close false',
    ]);
  });

  it('fires no events when a closed panel is closed', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await closePanel(instance);
    // A short wait to show nothing fires.
    await pause(300);
    expect(events.types()).toEqual([]);
  });

  it('fires no second pair of open events when an open panel is opened', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    await openPanel(instance);
    // A short wait to show nothing more fires.
    await pause(300);
    expect(events.types()).toEqual(OPEN_EVENTS);
  });

  it('fires the open events when the panel opens while the chat window is closed', async () => {
    const { instance } = await contractChat({ strings: STRINGS });
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    expect(events.types()).toEqual(OPEN_EVENTS);
  });

  it('fires no events for the workspace or history panels', async () => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      strings: STRINGS,
      history: { isOn: true, startClosed: true },
    });
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance, undefined, PanelType.WORKSPACE);
    expect(instance.state.get().customPanels.workspace.isOpen).toBe(true);
    await closePanel(instance, PanelType.WORKSPACE);
    expect(instance.state.get().customPanels.workspace.isOpen).toBe(false);
    await openPanel(instance, undefined, PanelType.HISTORY);
    expect(instance.state.get().customPanels.history.isOpen).toBe(true);
    await closePanel(instance, PanelType.HISTORY);
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
    // A short wait to show nothing fires.
    await pause(300);
    expect(events.types()).toEqual([]);
  });

  it('closes on restartConversation, firing pre:close and close', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    await act(() => instance.messaging.restartConversation());
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    expect(events.types()).toEqual([...OPEN_EVENTS, ...CLOSE_EVENTS]);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });
});

/** Records each panel event with what `customPanels.default.isOpen` read then. */
function recordWithOpenState(instance: ChatInstance) {
  const seen: string[] = [];
  instance.on(
    PANEL_EVENTS.map((type) => ({
      type,
      handler: () => {
        seen.push(
          `${type} ${instance.state.get().customPanels.default.isOpen}`
        );
      },
    }))
  );
  return seen;
}

// @covers event.customPanel:pre:open event.customPanel:open
// @covers event.customPanel:pre:close event.customPanel:close
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers state.customPanels.default.isOpen
describe('default custom panel pre events gate the change', () => {
  contractSetup();

  it('waits for an async pre:open handler before the panel opens and open resolves', async () => {
    const { instance } = await mountOpen();
    const gate = deferred();
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_OPEN,
      handler: () => gate.promise,
    });
    let resolved = false;
    let opening: Promise<void>;
    await act(async () => {
      opening = instance.customPanels
        .getPanel()
        .open({ disableAnimation: true })
        .then(() => {
          resolved = true;
        });
    });
    // A short wait to show the panel doesn't open while the handler runs.
    await pause();
    expect(resolved).toBe(false);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
    await act(async () => {
      gate.resolve();
      await opening;
    });
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
  });

  it.each([false, true])(
    'keeps the panel closed with its default name when pre:open cancels (after an await: %s)',
    async (afterAwait) => {
      const { instance } = await mountOpen();
      instance.once({
        type: BusEventType.CUSTOM_PANEL_PRE_OPEN,
        handler: async (event: BusEventCustomPanelPreOpen) => {
          if (afterAwait) {
            await Promise.resolve();
          }
          event.cancel = true;
        },
      });
      const events = recordEvents(instance, PANEL_EVENTS);
      let result: unknown = 'unset';
      await act(async () => {
        result = await instance.customPanels
          .getPanel()
          .open({ title: 'Canceled panel', disableAnimation: true });
      });
      // A short wait to show no open event follows.
      await pause(300);
      expect(result).toBeUndefined();
      expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_PRE_OPEN]);
      expect(instance.state.get().customPanels.default.isOpen).toBe(false);
      expect(allByRole('dialog', 'Canceled panel')).toHaveLength(0);

      // The panel still opens, with its new options, once nothing cancels.
      await openPanel(instance, { title: 'Opened panel' });
      await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
      expect(allByRole('dialog', 'Opened panel')).toHaveLength(1);
    }
  );

  it('keeps the panel open with its options when pre:close cancels', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance, { title: 'Kept panel' });
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: (event: BusEventCustomPanelPreClose) => {
        event.cancel = true;
      },
    });
    let result: unknown = 'unset';
    await act(async () => {
      result = await instance.customPanels.getPanel().close();
    });
    // A short wait to show no close event follows.
    await pause(300);
    expect(result).toBeUndefined();
    expect(events.types()).toEqual([
      ...OPEN_EVENTS,
      BusEventType.CUSTOM_PANEL_PRE_CLOSE,
    ]);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(allByRole('dialog', 'Kept panel')).toHaveLength(1);
  });

  it.each([
    [BusEventType.CUSTOM_PANEL_PRE_OPEN, false],
    [BusEventType.CUSTOM_PANEL_PRE_CLOSE, true],
  ] as const)(
    'rejects with the value a %s handler throws, logging it once and leaving the panel as it was',
    async (type, startOpen) => {
      const { instance } = await mountOpen();
      const events = recordEvents(instance, PANEL_EVENTS);
      if (startOpen) {
        await openPanel(instance, { title: 'Failing panel' });
        await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
      }
      events.clear();
      const failure = new Error('Contract panel failure');
      instance.once({
        type,
        handler: () => {
          throw failure;
        },
      });
      const panel = instance.customPanels.getPanel();
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      let rejection: unknown;
      try {
        await act(async () => {
          await (startOpen ? panel.close() : panel.open()).catch(
            (caught: unknown) => {
              rejection = caught;
            }
          );
        });
        // A short wait to show no post event follows.
        await pause(300);
        expect(
          error.mock.calls.filter((call) => call.includes(failure))
        ).toHaveLength(1);
      } finally {
        error.mockRestore();
      }
      expect(rejection).toBe(failure);
      expect(events.types()).toEqual([type]);
      expect(instance.state.get().customPanels.default.isOpen).toBe(startOpen);
    }
  );

  it('keeps the panel open, and skips the host back callback, when pre:close cancels a back button click', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    let backCalls = 0;
    await openPanel(instance, {
      onClickBack: () => {
        backCalls += 1;
      },
    });
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    const canceled = deferred();
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: (event: BusEventCustomPanelPreClose) => {
        event.cancel = true;
        canceled.resolve();
      },
    });
    await click(byRole('button', STRINGS.general_returnToAssistant));
    await act(() => canceled.promise);
    // A short wait to show no close follows.
    await pause(300);
    expect(events.types()).toEqual([
      ...OPEN_EVENTS,
      BusEventType.CUSTOM_PANEL_PRE_CLOSE,
    ]);
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(backCalls).toBe(0);

    // Without the cancel, the button closes the panel, then calls back.
    await click(byRole('button', STRINGS.general_returnToAssistant));
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    await waitFor(() => expect(backCalls).toBe(1));
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });
});

// @covers event.customPanel:pre:open event.customPanel:open
// @covers event.customPanel:pre:close event.customPanel:close
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers instance.messaging.restartConversation state.customPanels.default.isOpen
describe('default custom panel changes that overlap', () => {
  contractSetup();

  it('fires open then close, each once, when the panel closes before it finishes opening', async () => {
    const { instance } = await mountOpen();
    const seen = recordWithOpenState(instance);
    await act(async () => {
      await instance.customPanels.getPanel().open();
      await instance.customPanels.getPanel().close();
    });
    await waitFor(() => expect(seen).toHaveLength(4));
    // A short wait to show nothing fires twice.
    await pause(300);
    expect(seen).toEqual([
      'customPanel:pre:open false',
      'customPanel:open true',
      'customPanel:pre:close true',
      'customPanel:close false',
    ]);
  });

  it('fires the open still waiting for its transition once when the chat unmounts', async () => {
    const { instance, unmount } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_PRE_OPEN]);
    await act(async () => {
      unmount();
    });
    // A short wait to show it fires only once.
    await pause(300);
    expect(events.types()).toEqual(OPEN_EVENTS);
  });

  it('fires the open still waiting for its transition once when the chat window closes', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_PRE_OPEN]);
    await changeView(instance, ViewType.LAUNCHER);
    expect(events.types()).toEqual(OPEN_EVENTS);
    // A short wait to show it fires only once.
    await pause(300);
    expect(events.types()).toEqual(OPEN_EVENTS);
  });

  it('leaves the panel closed when a restart runs while pre:open waits', async () => {
    const { instance } = await mountOpen();
    const entered = deferred();
    const release = deferred();
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_OPEN,
      handler: () => {
        entered.resolve();
        return release.promise;
      },
    });
    const events = recordEvents(instance, PANEL_EVENTS);
    let opening: Promise<void>;
    await act(async () => {
      opening = instance.customPanels.getPanel().open({ title: 'Stale panel' });
      await entered.promise;
    });
    await act(() => instance.messaging.restartConversation());
    let result: unknown = 'unset';
    await act(async () => {
      release.resolve();
      result = await opening;
    });
    // A short wait to show nothing opens late.
    await pause(300);
    expect(result).toBeUndefined();
    expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_PRE_OPEN]);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });

  it('runs one close for a second back button click while the first waits on pre:close', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    let backCalls = 0;
    await openPanel(instance, {
      onClickBack: () => {
        backCalls += 1;
      },
    });
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    const release = deferred();
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: () => release.promise,
    });
    const back = byRole('button', STRINGS.general_returnToAssistant);
    await click(back);
    await click(back);
    await act(async () => {
      release.resolve();
    });
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    await waitFor(() => expect(backCalls).toBe(1));
    // A short wait to show the second click did nothing.
    await pause(300);
    expect(events.types()).toEqual([...OPEN_EVENTS, ...CLOSE_EVENTS]);
    expect(backCalls).toBe(1);
  });
});

// @covers event.customPanel:open event.customPanel:close
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers state.customPanels.default.isOpen
describe('default custom panel post events with no transition', () => {
  contractSetup();

  it('fires open and close as soon as the state changes while the chat window is closed', async () => {
    const { instance } = await contractChat({ strings: STRINGS });
    const seen = recordWithOpenState(instance);
    await openPanel(instance);
    expect(seen).toEqual([
      'customPanel:pre:open false',
      'customPanel:open true',
    ]);
    await closePanel(instance);
    expect(seen.slice(2)).toEqual([
      'customPanel:pre:close true',
      'customPanel:close false',
    ]);
  });

  it('fires open and close as soon as the state changes with disableAnimation', async () => {
    const { instance } = await mountOpen();
    const seen = recordWithOpenState(instance);
    await openPanel(instance, { disableAnimation: true });
    expect(seen).toEqual([
      'customPanel:pre:open false',
      'customPanel:open true',
    ]);
    await closePanel(instance);
    expect(seen.slice(2)).toEqual([
      'customPanel:pre:close true',
      'customPanel:close false',
    ]);
  });
});

// @covers event.customPanel:pre:close event.customPanel:close
// @covers instance.messaging.restartConversation instance.messaging.clearConversation
// @covers event.pre:restartConversation event.restartConversation
// @covers state.customPanels.default.isOpen
describe('default custom panel closed by a restart or a clear', () => {
  contractSetup();

  it('fires pre:close, then close once after isOpen reads false, even when pre:close cancels', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, { disableAnimation: true });
    instance.on({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: (event: BusEventCustomPanelPreClose) => {
        event.cancel = true;
      },
    });
    const seen = recordWithOpenState(instance);
    await act(() => instance.messaging.restartConversation());
    expect(seen).toEqual([
      'customPanel:pre:close true',
      'customPanel:close false',
    ]);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });

  it('closes the panel once a pre:close handler that never settles has had 5 seconds', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, { disableAnimation: true });
    // Recorded first: the bus waits on each pre:close handler in turn.
    const events = recordEvents(instance, [
      ...PANEL_EVENTS,
      BusEventType.RESTART_CONVERSATION,
    ]);
    const entered = deferred();
    instance.on({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: () => {
        entered.resolve();
        return new Promise<void>(() => {});
      },
    });
    controlTimeouts();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let restarted = false;
    try {
      await act(async () => {
        instance.messaging.restartConversation().then(() => {
          restarted = true;
        });
        await entered.promise;
      });
      await advance(4_999);
      expect(instance.state.get().customPanels.default.isOpen).toBe(true);
      expect(events.types()).toEqual([BusEventType.CUSTOM_PANEL_PRE_CLOSE]);
      await advance(1);
      await advance(1_000);
      expect(instance.state.get().customPanels.default.isOpen).toBe(false);
      expect(restarted).toBe(true);
      expect(
        error.mock.calls.filter((call) =>
          String(call[0]).includes(BusEventType.CUSTOM_PANEL_PRE_CLOSE)
        )
      ).toHaveLength(1);
    } finally {
      error.mockRestore();
    }
    expect(events.types()).toEqual([
      BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      BusEventType.CUSTOM_PANEL_CLOSE,
      BusEventType.RESTART_CONVERSATION,
    ]);
  });

  it('fires pre:close and close once on clearConversation, with no restart events', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, { disableAnimation: true });
    const events = recordEvents(instance, [
      ...PANEL_EVENTS,
      BusEventType.PRE_RESTART_CONVERSATION,
      BusEventType.RESTART_CONVERSATION,
    ]);
    await act(() => instance.messaging.clearConversation());
    // A short wait to show nothing fires twice.
    await pause(300);
    expect(events.types()).toEqual(CLOSE_EVENTS);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });

  it("fires pre:close once when its handler calls the panel's close()", async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, { disableAnimation: true });
    const events = recordEvents(instance, PANEL_EVENTS);
    let closing: Promise<void>;
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: () => {
        closing = instance.customPanels.getPanel().close();
      },
    });
    await act(async () => {
      await instance.messaging.restartConversation();
      await closing;
    });
    expect(events.types()).toEqual(CLOSE_EVENTS);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });

  it('fires pre:close once when the host closes the panel while a pre:close handler runs', async () => {
    const { instance } = await mountOpen();
    await openPanel(instance, { disableAnimation: true });
    const events = recordEvents(instance, PANEL_EVENTS);
    const entered = deferred();
    const release = deferred();
    instance.once({
      type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
      handler: () => {
        entered.resolve();
        return release.promise;
      },
    });
    let closedOnReturn: boolean;
    await act(async () => {
      const restarting = instance.messaging.restartConversation();
      await entered.promise;
      const closing = instance.customPanels
        .getPanel()
        .close()
        .then(() => {
          closedOnReturn = !instance.state.get().customPanels.default.isOpen;
        });
      release.resolve();
      await Promise.all([restarting, closing]);
    });
    expect(closedOnReturn).toBe(true);
    expect(events.types()).toEqual(CLOSE_EVENTS);
  });

  it('fires neither close event when the chat is destroyed', async () => {
    const { instance, unmount } = await mountOpen();
    await openPanel(instance, { disableAnimation: true });
    const events = recordEvents(instance, PANEL_EVENTS);
    await act(async () => {
      await unmount();
    });
    // A short wait to show nothing fires.
    await pause(300);
    expect(events.types()).toEqual([]);
  });
});

// @covers writeable-element.customPanelElement instance.customPanels.getPanel().open
// @covers instance.customPanels.getPanel().close
describe('customPanelElement', () => {
  contractSetup();

  it('is hidden while the default panel is closed', async () => {
    const { instance } = await mountOpen();
    const content = writePanelContent(instance);
    expect(isHidden(content)).toBe(true);
  });

  it('shows while the default panel is open, and hides again once it closes', async () => {
    const { instance } = await mountOpen();
    const content = writePanelContent(instance);
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    expect(isHidden(content)).toBe(false);

    await closePanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    expect(isHidden(content)).toBe(true);
  });

  it('stays hidden while only the workspace panel is open', async () => {
    const { instance } = await mountOpen();
    const content = writePanelContent(instance);
    await openPanel(instance, undefined, PanelType.WORKSPACE);
    // A short wait to show the custom panel doesn't open.
    await pause(300);
    expect(isHidden(content)).toBe(true);
  });

  // @covers export.aiChatEntry.PageObjectId
  it('shows inside the element with the custom panel test ID while open', async () => {
    const { instance } = await mountOpen();
    const content = writePanelContent(instance);
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    const panel = getByTestId(PageObjectId.CUSTOM_PANEL);
    expect(isHidden(panel)).toBe(false);
    expect(isShownWithin(content, panel)).toBe(true);
  });
});

// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers event.customPanel:pre:close event.customPanel:close config.strings
describe('default custom panel options', () => {
  contractSetup();

  it('names the open panel with options.title', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance, { title: 'Contract title' });
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    expect(allByRole('dialog', 'Contract title')).toHaveLength(1);
    expect(allByRole('dialog', STRINGS.aria_customPanel)).toHaveLength(0);
  });

  it('names the open panel with aria_customPanel when no title is given', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    expect(allByRole('dialog', STRINGS.aria_customPanel)).toHaveLength(0);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    expect(allByRole('dialog', STRINGS.aria_customPanel)).toHaveLength(1);
  });

  it('closes from its back button, firing pre:close and close', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance);
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    await click(byRole('button', STRINGS.general_returnToAssistant));
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_CLOSE);
    expect(events.types()).toEqual([...OPEN_EVENTS, ...CLOSE_EVENTS]);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
  });

  it('shows no back button with hideBackButton', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, PANEL_EVENTS);
    await openPanel(instance, { hideBackButton: true });
    await waitForEvent(events, BusEventType.CUSTOM_PANEL_OPEN);
    expect(allByRole('dialog', STRINGS.aria_customPanel)).toHaveLength(1);
    expect(allByRole('button', STRINGS.general_returnToAssistant)).toHaveLength(
      0
    );
  });
});
