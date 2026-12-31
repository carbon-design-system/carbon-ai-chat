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
  BusEvent,
  BusEventType,
  BusEventWorkspaceClose,
  BusEventWorkspaceOpen,
  BusEventWorkspacePreClose,
  BusEventWorkspacePreOpen,
  ChatInstance,
  MessageResponseTypes,
  PanelType,
  PreviewCardItem,
  WorkspaceCustomPanelConfigOptions,
} from '../../../aiChatEntry';
import {
  advance,
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  deferred,
  isHidden,
  isInFlatTree,
  pause,
  recordEvents,
  responseOf,
} from '../helpers/contract';

const WORKSPACE_EVENTS = [
  BusEventType.WORKSPACE_PRE_OPEN,
  BusEventType.WORKSPACE_OPEN,
  BusEventType.WORKSPACE_PRE_CLOSE,
  BusEventType.WORKSPACE_CLOSE,
];

type WorkspaceEvent =
  | BusEventWorkspacePreOpen
  | BusEventWorkspaceOpen
  | BusEventWorkspacePreClose
  | BusEventWorkspaceClose;

/** The options a host opens the workspace with in most tests. */
const OPTIONS: WorkspaceCustomPanelConfigOptions = {
  title: 'Contract workspace',
  preferredLocation: 'start',
  workspaceId: 'contract-workspace',
  additionalData: { source: 'contract' },
};

/** The workspace state before anything opens it, and after it closes. */
const CLOSED = {
  isOpen: false,
  options: { preferredLocation: 'end' },
  workspaceID: undefined as string | undefined,
  additionalData: undefined as unknown,
};

/** Mounts an open chat. */
async function mountOpen() {
  return contractChat({ openChatByDefault: true });
}

function workspacePanel(instance: ChatInstance) {
  return instance.customPanels.getPanel(PanelType.WORKSPACE);
}

/** Opens the workspace the way a host would, and waits for the call. */
async function openWorkspace(
  instance: ChatInstance,
  options?: WorkspaceCustomPanelConfigOptions
): Promise<void> {
  await act(() => workspacePanel(instance).open(options));
}

/** Closes the workspace the way a host would, and waits for the call. */
async function closeWorkspace(instance: ChatInstance): Promise<void> {
  await act(() => workspacePanel(instance).close());
}

/** An event's type, workspace ID, and additional data. */
function summary(event: BusEvent) {
  const { data } = event as WorkspaceEvent;
  return {
    type: event.type,
    workspaceId: data.workspaceId,
    additionalData: data.additionalData,
  };
}

/** Writes a span into the workspace's writeable element. */
function writeWorkspaceContent(instance: ChatInstance): HTMLElement {
  const span = document.createElement('span');
  span.textContent = 'Contract workspace content';
  instance.writeableElements.workspacePanelElement.append(span);
  return span;
}

// @covers state.workspace state.workspace.isOpen state.workspace.options
// @covers state.workspace.options.preferredLocation state.workspace.workspaceID
// @covers state.workspace.additionalData state.customPanels.workspace
// @covers state.customPanels.workspace.isOpen state.customPanels.workspace.options
// @covers state.customPanels.workspace.workspaceID
// @covers state.customPanels.workspace.additionalData
// @covers state.workspace.options.title state.workspace.options.workspaceId
// @covers state.workspace.options.additionalData
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
describe('workspace state', () => {
  contractSetup();

  it('starts closed, at the end, with no ID or data', async () => {
    const { instance } = await mountOpen();
    expect(instance.state.get().workspace).toEqual(CLOSED);
    expect(instance.state.get().customPanels.workspace).toEqual(CLOSED);
  });

  it('holds the opened workspace: isOpen, the options it opened with, ID, and data', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const expected = {
      isOpen: true,
      options: OPTIONS,
      workspaceID: 'contract-workspace',
      additionalData: { source: 'contract' },
    };
    expect(instance.state.get().workspace).toEqual(expected);
    expect(instance.state.get().customPanels.workspace).toEqual(expected);
  });

  // @covers event.workspace:pre:close
  // MAIN-NOTES M89: restart resets the workspace without its close handlers.
  it('closes on restartConversation without calling a pre:close handler that would throw', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    expect(instance.state.get().workspace.isOpen).toBe(true);
    const handler = vi.fn(() => {
      throw new Error('Contract pre:close failure');
    });
    instance.on({ type: BusEventType.WORKSPACE_PRE_CLOSE, handler });
    const events = recordEvents(instance, [BusEventType.RESTART_CONVERSATION]);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(() => instance.messaging.restartConversation());
    } finally {
      error.mockRestore();
    }
    expect(handler).not.toHaveBeenCalled();
    expect(instance.state.get().workspace).toEqual(CLOSED);
    expect(events.types()).toEqual([BusEventType.RESTART_CONVERSATION]);
  });

  // @covers event.workspace:pre:close instance.messaging.restartConversation
  it('finishes at once a close whose pre:close handler awaits restartConversation, closing the workspace', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const events = recordEvents(instance, [
      ...WORKSPACE_EVENTS,
      BusEventType.RESTART_CONVERSATION,
    ]);
    let restarted = false;
    instance.once({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: async () => {
        await instance.messaging.restartConversation();
        restarted = true;
      },
    });
    vi.useFakeTimers();
    let closed = false;
    await act(async () => {
      workspacePanel(instance)
        .close()
        .then(() => {
          closed = true;
        });
    });
    // No timer runs, so the close can't be waiting on one.
    await advance(0);
    expect(closed).toBe(true);
    expect(restarted).toBe(true);
    expect(instance.state.get().workspace).toEqual(CLOSED);
    expect(events.types()).toEqual([
      BusEventType.WORKSPACE_PRE_CLOSE,
      BusEventType.RESTART_CONVERSATION,
      BusEventType.WORKSPACE_CLOSE,
    ]);
  });

  it('opens at the end with no ID or data when open gets no options', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance);
    expect(instance.state.get().workspace).toEqual({ ...CLOSED, isOpen: true });
  });

  it('returns to the closed default on close, dropping the ID, data, and location', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    await closeWorkspace(instance);
    expect(instance.state.get().workspace).toEqual(CLOSED);
    expect(instance.state.get().customPanels.workspace).toEqual(CLOSED);
  });

  it('leaves the default and history panels closed', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    expect(instance.state.get().customPanels.default.isOpen).toBe(false);
    expect(instance.state.get().customPanels.history.isOpen).toBe(false);
  });

  // @covers event.workspace:pre:close event.workspace:close
  it('closes on restartConversation without workspace events', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    expect(instance.state.get().workspace.isOpen).toBe(true);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await act(() => instance.messaging.restartConversation());
    expect(instance.state.get().workspace).toEqual(CLOSED);
    expect(events.events.map(summary)).toEqual([]);
  });

  // @covers event.workspace:pre:close event.workspace:close
  // @covers instance.messaging.clearConversation
  it('closes on clearConversation without workspace events', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    expect(instance.state.get().workspace.isOpen).toBe(true);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await act(() => instance.messaging.clearConversation());
    expect(instance.state.get().workspace).toEqual(CLOSED);
    expect(events.events.map(summary)).toEqual([]);
  });

  // @covers event.workspace:pre:close instance.messaging.clearConversation
  it('closes on clearConversation without calling a pre:close handler that would throw', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    expect(instance.state.get().workspace.isOpen).toBe(true);
    const failure = new Error('Contract pre:close failure');
    const handler = vi.fn(() => {
      throw failure;
    });
    instance.on({ type: BusEventType.WORKSPACE_PRE_CLOSE, handler });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(() => instance.messaging.clearConversation());
      expect(error.mock.calls.some((call) => call.includes(failure))).toBe(
        false
      );
    } finally {
      error.mockRestore();
    }
    expect(handler).not.toHaveBeenCalled();
    expect(instance.state.get().workspace).toEqual(CLOSED);
  });
});

// @covers event.workspace:pre:open event.workspace:open
// @covers event.workspace:pre:close event.workspace:close
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers state.workspace.isOpen
describe('workspace events', () => {
  contractSetup();

  it('fires pre:open then open with the workspaceId and additionalData', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance, OPTIONS);
    expect(events.events.map(summary)).toEqual([
      {
        type: BusEventType.WORKSPACE_PRE_OPEN,
        workspaceId: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
      {
        type: BusEventType.WORKSPACE_OPEN,
        workspaceId: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
    ]);
  });

  it('fires pre:close then close with the ID and data the workspace opened with', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await closeWorkspace(instance);
    expect(events.events.map(summary)).toEqual([
      {
        type: BusEventType.WORKSPACE_PRE_CLOSE,
        workspaceId: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
      {
        type: BusEventType.WORKSPACE_CLOSE,
        workspaceId: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
    ]);
  });

  it('fires pre:open while closed and open once open; pre:close while open and close once closed', async () => {
    const { instance } = await mountOpen();
    const seen: string[] = [];
    instance.on(
      WORKSPACE_EVENTS.map((type) => ({
        type,
        handler: () => {
          seen.push(`${type} ${instance.state.get().workspace.isOpen}`);
        },
      }))
    );
    await openWorkspace(instance, OPTIONS);
    await closeWorkspace(instance);
    expect(seen).toEqual([
      'workspace:pre:open false',
      'workspace:open true',
      'workspace:pre:close true',
      'workspace:close false',
    ]);
  });

  it('fires both events with no ID or data when open gets no options', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance);
    expect(events.events.map(summary)).toEqual([
      {
        type: BusEventType.WORKSPACE_PRE_OPEN,
        workspaceId: undefined,
        additionalData: undefined,
      },
      {
        type: BusEventType.WORKSPACE_OPEN,
        workspaceId: undefined,
        additionalData: undefined,
      },
    ]);
  });

  it('waits for an async pre:open handler before opening and resolving', async () => {
    const { instance } = await mountOpen();
    const gate = deferred();
    instance.on({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: () => gate.promise,
    });
    let resolved = false;
    let opening: Promise<void>;
    await act(async () => {
      opening = workspacePanel(instance)
        .open(OPTIONS)
        .then(() => {
          resolved = true;
        });
    });
    // A short wait to show the workspace doesn't open while the handler runs.
    await pause();
    expect(resolved).toBe(false);
    expect(instance.state.get().workspace.isOpen).toBe(false);

    await act(async () => {
      gate.resolve();
      await opening;
    });
    expect(resolved).toBe(true);
    expect(instance.state.get().workspace.isOpen).toBe(true);
  });

  it('hands every event a frozen copy of the data, never the object the host opened with', async () => {
    const { instance } = await mountOpen();
    const additionalData = { source: 'host', nested: { value: 1 } };
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance, {
      workspaceId: 'contract-workspace',
      additionalData,
    });
    await closeWorkspace(instance);
    expect(events.types()).toEqual(WORKSPACE_EVENTS);
    for (const event of events.events as WorkspaceEvent[]) {
      expect(event.data.additionalData).toEqual(additionalData);
      expect(event.data.additionalData).not.toBe(additionalData);
      expect(Object.isFrozen(event.data)).toBe(true);
      expect(Object.isFrozen(event.data.additionalData)).toBe(true);
      expect(
        Object.isFrozen(
          (event.data.additionalData as typeof additionalData).nested
        )
      ).toBe(true);
    }
    expect(Object.isFrozen(additionalData)).toBe(false);
  });

  // @covers instance.state.subscribe
  it('hands each pre:open its own data when a state listener opens another workspace', async () => {
    const { instance } = await mountOpen();
    const replacement = { source: 'replacement' };
    const seen: unknown[] = [];
    instance.on({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: (event: BusEventWorkspacePreOpen) => {
        seen.push(event.data.additionalData);
      },
    });
    let replacementOpen: Promise<void> | undefined;
    const unsubscribe = instance.state.subscribe(() => {
      if (
        !replacementOpen &&
        instance.state.get().workspace.workspaceID === 'first-workspace'
      ) {
        replacementOpen = workspacePanel(instance).open({
          workspaceId: 'second-workspace',
          additionalData: replacement,
        });
      }
    });
    try {
      await openWorkspace(instance, {
        workspaceId: 'first-workspace',
        additionalData: { source: 'first' },
      });
      await act(() => replacementOpen);
    } finally {
      unsubscribe();
    }
    expect(replacementOpen).toBeDefined();
    expect(seen).toEqual([{ source: 'first' }, replacement]);
    expect(instance.state.get().workspace).toMatchObject({
      isOpen: true,
      workspaceID: 'second-workspace',
      additionalData: replacement,
    });
  });

  it('fires no events when a closed workspace is closed', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await closeWorkspace(instance);
    // A short wait to show nothing fires.
    await pause();
    expect(events.types()).toEqual([]);
    expect(instance.state.get().workspace).toEqual(CLOSED);
  });

  it('gates the new open first, then closes the open workspace, and each event carries its own ID and data', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance, {
      workspaceId: 'second-workspace',
      additionalData: { source: 'second' },
    });
    const first = {
      workspaceId: 'contract-workspace',
      additionalData: { source: 'contract' },
    };
    const second = {
      workspaceId: 'second-workspace',
      additionalData: { source: 'second' },
    };
    expect(events.events.map(summary)).toEqual([
      { type: BusEventType.WORKSPACE_PRE_OPEN, ...second },
      { type: BusEventType.WORKSPACE_PRE_CLOSE, ...first },
      { type: BusEventType.WORKSPACE_CLOSE, ...first },
      { type: BusEventType.WORKSPACE_OPEN, ...second },
    ]);
    expect(instance.state.get().workspace).toEqual({
      isOpen: true,
      options: { preferredLocation: 'end', ...second },
      workspaceID: 'second-workspace',
      additionalData: { source: 'second' },
    });
  });

  it('closes the first of two overlapping opens through its own events before the second replaces it', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    const entered = deferred();
    const release = deferred();
    instance.once({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: () => {
        entered.resolve();
        return release.promise;
      },
    });
    const first = { workspaceId: 'first-open', additionalData: { n: 1 } };
    const second = { workspaceId: 'second-open', additionalData: { n: 2 } };
    let opening: Promise<unknown>;
    await act(async () => {
      opening = Promise.all([
        workspacePanel(instance).open(first),
        workspacePanel(instance).open(second),
      ]);
      await entered.promise;
    });
    // Lets the second open's pre:open finish while the first open's close still waits.
    await pause();
    await act(async () => {
      release.resolve();
      await opening;
    });
    const original = {
      workspaceId: 'contract-workspace',
      additionalData: { source: 'contract' },
    };
    expect(events.events.map(summary)).toEqual([
      { type: BusEventType.WORKSPACE_PRE_OPEN, ...first },
      { type: BusEventType.WORKSPACE_PRE_OPEN, ...second },
      { type: BusEventType.WORKSPACE_PRE_CLOSE, ...original },
      { type: BusEventType.WORKSPACE_CLOSE, ...original },
      { type: BusEventType.WORKSPACE_OPEN, ...first },
      { type: BusEventType.WORKSPACE_PRE_CLOSE, ...first },
      { type: BusEventType.WORKSPACE_CLOSE, ...first },
      { type: BusEventType.WORKSPACE_OPEN, ...second },
    ]);
    expect(instance.state.get().workspace).toMatchObject({
      isOpen: true,
      workspaceID: 'second-open',
      additionalData: { n: 2 },
    });
  });

  // MAIN-NOTES M88: overlapping workspace calls aren't queued. The open
  // stores its ID and data only after pre:open accepts, so the close finds
  // nothing to close and the open keeps them.
  it('a close during pre:open leaves the pending open to finish', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    const entered = deferred();
    const release = deferred();
    instance.once({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: () => {
        entered.resolve();
        return release.promise;
      },
    });
    let opening: Promise<void>;
    await act(async () => {
      opening = workspacePanel(instance).open(OPTIONS);
      await entered.promise;
    });
    expect(instance.state.get().workspace.isOpen).toBe(false);
    await closeWorkspace(instance);
    expect(instance.state.get().workspace.isOpen).toBe(false);
    expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_OPEN]);
    await act(async () => {
      release.resolve();
      await opening;
    });
    expect(events.events.map(summary)).toEqual([
      {
        type: BusEventType.WORKSPACE_PRE_OPEN,
        workspaceId: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
      {
        type: BusEventType.WORKSPACE_OPEN,
        workspaceId: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
    ]);
    expect(instance.state.get().workspace).toEqual({
      isOpen: true,
      options: OPTIONS,
      workspaceID: 'contract-workspace',
      additionalData: { source: 'contract' },
    });
  });

  it('finishes an open whose open handler awaits close, leaving the workspace closed', async () => {
    const { instance } = await mountOpen();
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    let closed = false;
    instance.once({
      type: BusEventType.WORKSPACE_OPEN,
      handler: async () => {
        await workspacePanel(instance).close();
        closed = true;
      },
    });
    await openWorkspace(instance, OPTIONS);
    // The open doesn't wait for its notice, so the close lands after it.
    await waitFor(() => expect(closed).toBe(true));
    expect(events.types()).toEqual(WORKSPACE_EVENTS);
    expect(instance.state.get().workspace).toEqual(CLOSED);
  });

  it('keeps the open workspace when its pre:close handler throws during another open, and that open rejects', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    const failure = new Error('Contract pre:close failure');
    const handler = vi.fn(() => {
      throw failure;
    });
    instance.on({ type: BusEventType.WORKSPACE_PRE_CLOSE, handler });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let rejection: unknown;
    try {
      await act(async () => {
        await workspacePanel(instance)
          .open({ workspaceId: 'second-workspace' })
          .catch((caught: unknown) => {
            rejection = caught;
          });
      });
      expect(
        error.mock.calls.filter((call) => call.includes(failure))
      ).toHaveLength(1);
    } finally {
      error.mockRestore();
    }
    expect(rejection).toBe(failure);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(
      events.events.map((event) => [event.type, summary(event).workspaceId])
    ).toEqual([
      [BusEventType.WORKSPACE_PRE_OPEN, 'second-workspace'],
      [BusEventType.WORKSPACE_PRE_CLOSE, 'contract-workspace'],
    ]);
    expect(instance.state.get().workspace).toEqual({
      isOpen: true,
      options: OPTIONS,
      workspaceID: 'contract-workspace',
      additionalData: { source: 'contract' },
    });
  });
});

// @covers event.workspace:pre:open event.workspace:open
// @covers event.workspace:pre:close event.workspace:close
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers state.workspace state.workspace.isOpen state.workspace.workspaceID
// @covers state.workspace.additionalData
describe('workspace pre events gate the change', () => {
  contractSetup();

  it('runs pre:open before the chat stores the new ID or data', async () => {
    const { instance } = await mountOpen();
    const seen: unknown[] = [];
    instance.on({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: () => {
        seen.push(instance.state.get().workspace);
      },
    });
    await openWorkspace(instance, OPTIONS);
    await openWorkspace(instance, {
      workspaceId: 'second-workspace',
      additionalData: { source: 'second' },
    });
    // The second pre:open still sees the first workspace, open.
    expect(seen).toEqual([
      CLOSED,
      {
        isOpen: true,
        options: OPTIONS,
        workspaceID: 'contract-workspace',
        additionalData: { source: 'contract' },
      },
    ]);
  });

  it.each([false, true])(
    'leaves the workspace closed with nothing stored when pre:open cancels (after an await: %s)',
    async (afterAwait) => {
      const { instance } = await mountOpen();
      instance.on({
        type: BusEventType.WORKSPACE_PRE_OPEN,
        handler: async (event: BusEventWorkspacePreOpen) => {
          if (afterAwait) {
            await Promise.resolve();
          }
          event.cancel = true;
        },
      });
      const events = recordEvents(instance, WORKSPACE_EVENTS);
      let result: unknown = 'unset';
      await act(async () => {
        result = await workspacePanel(instance).open(OPTIONS);
      });
      expect(result).toBeUndefined();
      expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_OPEN]);
      expect(instance.state.get().workspace).toEqual(CLOSED);
    }
  );

  it('leaves the workspace open with its ID and data when pre:close cancels', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    instance.on({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: (event: BusEventWorkspacePreClose) => {
        event.cancel = true;
      },
    });
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    let result: unknown = 'unset';
    await act(async () => {
      result = await workspacePanel(instance).close();
    });
    expect(result).toBeUndefined();
    expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_CLOSE]);
    expect(instance.state.get().workspace).toEqual({
      isOpen: true,
      options: OPTIONS,
      workspaceID: 'contract-workspace',
      additionalData: { source: 'contract' },
    });
  });

  it.each([
    [
      'throws',
      (failure: Error) => () => {
        throw failure;
      },
    ],
    ['rejects', (failure: Error) => () => Promise.reject(failure)],
  ] as const)(
    'rejects open with the value a pre:open handler %s, logging it once and leaving the workspace closed',
    async (_how, makeHandler) => {
      const { instance } = await mountOpen();
      const failure = new Error('Contract pre:open failure');
      // Recorded first: a failing handler skips the handlers after it.
      const events = recordEvents(instance, WORKSPACE_EVENTS);
      instance.on({
        type: BusEventType.WORKSPACE_PRE_OPEN,
        handler: makeHandler(failure),
      });
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      let rejection: unknown;
      try {
        await act(async () => {
          await workspacePanel(instance)
            .open(OPTIONS)
            .catch((caught: unknown) => {
              rejection = caught;
            });
        });
        expect(
          error.mock.calls.filter((call) => call.includes(failure))
        ).toHaveLength(1);
      } finally {
        error.mockRestore();
      }
      expect(rejection).toBe(failure);
      expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_OPEN]);
      expect(instance.state.get().workspace).toEqual(CLOSED);
    }
  );

  it('rejects close with the value a pre:close handler throws, leaving the workspace open', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    const failure = new Error('Contract pre:close failure');
    // Recorded first: a failing handler skips the handlers after it.
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    instance.on({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: () => {
        throw failure;
      },
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let rejection: unknown;
    try {
      await act(async () => {
        await workspacePanel(instance)
          .close()
          .catch((caught: unknown) => {
            rejection = caught;
          });
      });
    } finally {
      error.mockRestore();
    }
    expect(rejection).toBe(failure);
    expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_CLOSE]);
    expect(instance.state.get().workspace.isOpen).toBe(true);
    expect(instance.state.get().workspace.workspaceID).toBe(
      'contract-workspace'
    );
  });

  it('leaves the open workspace as it was when the replacing open’s pre:open cancels', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    instance.once({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: (event: BusEventWorkspacePreOpen) => {
        event.cancel = true;
      },
    });
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance, {
      workspaceId: 'second-workspace',
      additionalData: { source: 'second' },
    });
    expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_OPEN]);
    expect(instance.state.get().workspace).toEqual({
      isOpen: true,
      options: OPTIONS,
      workspaceID: 'contract-workspace',
      additionalData: { source: 'contract' },
    });
  });

  it('stops the replacing open when the open workspace’s pre:close cancels', async () => {
    const { instance } = await mountOpen();
    await openWorkspace(instance, OPTIONS);
    instance.once({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: (event: BusEventWorkspacePreClose) => {
        event.cancel = true;
      },
    });
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance, { workspaceId: 'second-workspace' });
    expect(events.types()).toEqual([
      BusEventType.WORKSPACE_PRE_OPEN,
      BusEventType.WORKSPACE_PRE_CLOSE,
    ]);
    expect(instance.state.get().workspace.workspaceID).toBe(
      'contract-workspace'
    );
  });

  it('doesn’t hold the next call for an open or close handler that never settles', async () => {
    const { instance } = await mountOpen();
    const never = new Promise<void>(() => {});
    instance.on([
      { type: BusEventType.WORKSPACE_OPEN, handler: () => never },
      { type: BusEventType.WORKSPACE_CLOSE, handler: () => never },
    ]);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await openWorkspace(instance, OPTIONS);
    await closeWorkspace(instance);
    await openWorkspace(instance, OPTIONS);
    expect(events.types()).toEqual([
      ...WORKSPACE_EVENTS,
      ...WORKSPACE_EVENTS.slice(0, 2),
    ]);
    expect(instance.state.get().workspace.isOpen).toBe(true);
  });
});

// @covers writeable-element.workspacePanelElement
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
describe('workspacePanelElement', () => {
  contractSetup();

  it('does not show while the workspace is closed', async () => {
    const { instance } = await mountOpen();
    const content = writeWorkspaceContent(instance);
    expect(isInFlatTree(content)).toBe(false);
  });

  it('shows while the workspace is open, and goes once it closes', async () => {
    const { instance } = await mountOpen();
    const content = writeWorkspaceContent(instance);
    await openWorkspace(instance, OPTIONS);
    await waitFor(() => {
      expect(isInFlatTree(content)).toBe(true);
      expect(isHidden(content)).toBe(false);
    });

    await closeWorkspace(instance);
    await waitFor(() => expect(isInFlatTree(content)).toBe(false));
  });

  it('does not show while only the default panel is open', async () => {
    const { instance } = await mountOpen();
    const content = writeWorkspaceContent(instance);
    await act(() => instance.customPanels.getPanel().open());
    expect(instance.state.get().customPanels.default.isOpen).toBe(true);
    expect(instance.state.get().workspace.isOpen).toBe(false);
    // A short wait to show the workspace doesn't open.
    await pause(300);
    expect(isInFlatTree(content)).toBe(false);
  });
});

// Copy the tests set through `strings`, so they find the preview card's button
// by an accessible name they own rather than by the chat's default text.
const STRINGS = {
  previewCard_viewDetails: 'Contract view details',
  previewCard_viewing: 'Contract viewing',
};

/** Mounts an open chat with no welcome and the test strings. */
async function mountForCards() {
  return contractChat({
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    strings: STRINGS,
  });
}

/** A preview card with these fields, in a response with ID `r-card`. */
function previewCard(extra: Partial<PreviewCardItem> = {}): PreviewCardItem {
  return {
    response_type: MessageResponseTypes.PREVIEW_CARD,
    title: 'Contract card',
    workspace_options: { preferredLocation: 'start' },
    ...extra,
  } as PreviewCardItem;
}

/** Mounts an open chat, adds a response holding `item`, and clicks it open. */
async function openFromCard(item: PreviewCardItem) {
  const { instance } = await mountForCards();
  const events = recordEvents(instance, WORKSPACE_EVENTS);
  await act(() => instance.messaging.addMessage(responseOf('r-card', [item])));
  await click(byRole('button', STRINGS.previewCard_viewDetails));
  await waitFor(() =>
    expect(events.types()).toEqual([
      BusEventType.WORKSPACE_PRE_OPEN,
      BusEventType.WORKSPACE_OPEN,
    ])
  );
  return { instance, events };
}

// @covers event.workspace:pre:open event.workspace:open state.workspace
// @covers state.workspace.isOpen state.workspace.options.preferredLocation
// @covers state.workspace.workspaceID state.workspace.additionalData
// @covers response-type.preview_card
describe('workspace opened from a preview card', () => {
  contractSetup();

  it('opens with the card workspace_options, and its events carry the card item and its response', async () => {
    const item = previewCard();
    const { instance, events } = await openFromCard(item);
    expect(instance.state.get().workspace).toEqual({
      ...CLOSED,
      isOpen: true,
      options: { preferredLocation: 'start' },
    });
    for (const event of events.events as WorkspaceEvent[]) {
      expect(event.data.message).toEqual(item);
      expect(event.data.fullMessage.id).toBe('r-card');
      expect(event.data.fullMessage.output.generic).toEqual([item]);
    }
  });

  // Records the known `main` bug "A preview card whose `workspace_id` or
  // `additional_data` is non-empty opens a workspace whose four events give
  // `undefined` for `message` and `fullMessage`" (INTENDED.md, Known `main`
  // bugs).
  it('opens under the card workspace_id and additional_data; its events then carry no message', async () => {
    const { instance, events } = await openFromCard(
      previewCard({
        workspace_id: 'card-workspace',
        additional_data: { from: 'card' },
      })
    );
    expect(instance.state.get().workspace).toEqual({
      isOpen: true,
      options: {
        preferredLocation: 'start',
        workspaceId: 'card-workspace',
        additionalData: { from: 'card' },
      },
      workspaceID: 'card-workspace',
      additionalData: { from: 'card' },
    });
    expect(
      (events.events as WorkspaceEvent[]).map((event) => ({
        ...summary(event),
        message: event.data.message,
        fullMessage: event.data.fullMessage,
      }))
    ).toEqual(
      [BusEventType.WORKSPACE_PRE_OPEN, BusEventType.WORKSPACE_OPEN].map(
        (type) => ({
          type,
          workspaceId: 'card-workspace',
          additionalData: { from: 'card' },
          message: undefined as unknown,
          fullMessage: undefined as unknown,
        })
      )
    );
  });

  // @covers config.strings
  it('labels the button with the strings for view details, then viewing once its workspace is open', async () => {
    await openFromCard(previewCard({ workspace_id: 'card-workspace' }));
    await waitFor(() =>
      expect(allByRole('button', STRINGS.previewCard_viewing)).toHaveLength(1)
    );
    expect(allByRole('button', STRINGS.previewCard_viewDetails)).toHaveLength(
      0
    );
  });

  it('gates another card’s open, then closes the workspace one card opened, then opens its own', async () => {
    const { instance } = await mountForCards();
    await act(() =>
      instance.messaging.addMessage(
        responseOf('r-cards', [
          previewCard({ title: 'Card A', workspace_id: 'card-a' }),
          previewCard({ title: 'Card B', workspace_id: 'card-b' }),
        ])
      )
    );
    const [cardA, cardB] = allByRole('button', STRINGS.previewCard_viewDetails);
    await click(cardA);
    await waitFor(() =>
      expect(instance.state.get().workspace.workspaceID).toBe('card-a')
    );
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await click(cardB);
    await waitFor(() => expect(events.types()).toHaveLength(4));
    expect(
      events.events.map((event) => [event.type, summary(event).workspaceId])
    ).toEqual([
      [BusEventType.WORKSPACE_PRE_OPEN, 'card-b'],
      [BusEventType.WORKSPACE_PRE_CLOSE, 'card-a'],
      [BusEventType.WORKSPACE_CLOSE, 'card-a'],
      [BusEventType.WORKSPACE_OPEN, 'card-b'],
    ]);
    expect(instance.state.get().workspace.isOpen).toBe(true);
    expect(instance.state.get().workspace.workspaceID).toBe('card-b');
  });

  it('freezes the card item and its response in every event, so an edit attempt changes nothing stored', async () => {
    const item = previewCard();
    const { instance, events } = await openFromCard(item);
    await act(() => workspacePanel(instance).close());
    expect(events.types()).toEqual(WORKSPACE_EVENTS);
    for (const event of events.events as WorkspaceEvent[]) {
      expect(Object.isFrozen(event.data.message)).toBe(true);
      expect(Object.isFrozen(event.data.fullMessage)).toBe(true);
      expect(() => {
        (event.data.message as { title: string }).title = 'Edited';
      }).toThrow(TypeError);
    }
    const stored = instance.state
      .get()
      .messages.find(({ id }) => id === 'r-card');
    expect(
      (stored as { output: { generic: PreviewCardItem[] } }).output.generic[0]
        .title
    ).toBe('Contract card');
  });

  it('leaves another card’s workspace open, with its own ID and data, when a card’s pre:open cancels', async () => {
    const { instance } = await mountForCards();
    await act(() =>
      instance.messaging.addMessage(
        responseOf('r-cards', [
          previewCard({
            title: 'Card A',
            workspace_id: 'card-a',
            additional_data: { from: 'a' },
          }),
          previewCard({ title: 'Card B', workspace_id: 'card-b' }),
        ])
      )
    );
    const [cardA, cardB] = allByRole('button', STRINGS.previewCard_viewDetails);
    await click(cardA);
    await waitFor(() =>
      expect(instance.state.get().workspace.workspaceID).toBe('card-a')
    );
    const canceled = deferred();
    instance.once({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: (event: BusEventWorkspacePreOpen) => {
        event.cancel = true;
        canceled.resolve();
      },
    });
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await click(cardB);
    await act(() => canceled.promise);
    // A short wait to show nothing more fires.
    await pause();
    expect(events.types()).toEqual([BusEventType.WORKSPACE_PRE_OPEN]);
    expect(instance.state.get().workspace).toMatchObject({
      isOpen: true,
      workspaceID: 'card-a',
      additionalData: { from: 'a' },
    });
  });

  it('keeps a card’s workspace open when its pre:close handler throws as another card opens, logging the error once', async () => {
    const { instance } = await mountForCards();
    await act(() =>
      instance.messaging.addMessage(
        responseOf('r-cards', [
          previewCard({ title: 'Card A', workspace_id: 'card-a' }),
          previewCard({ title: 'Card B', workspace_id: 'card-b' }),
        ])
      )
    );
    const [cardA, cardB] = allByRole('button', STRINGS.previewCard_viewDetails);
    await click(cardA);
    await waitFor(() =>
      expect(instance.state.get().workspace.workspaceID).toBe('card-a')
    );
    const failure = new Error('Contract pre:close failure');
    const handler = vi.fn(() => {
      throw failure;
    });
    instance.on({ type: BusEventType.WORKSPACE_PRE_CLOSE, handler });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await click(cardB);
      await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
      // A short wait lets a rejection nothing caught surface and fail the test.
      await pause();
      expect(
        error.mock.calls.filter((call) => call.includes(failure))
      ).toHaveLength(1);
    } finally {
      error.mockRestore();
    }
    expect(instance.state.get().workspace.isOpen).toBe(true);
    expect(instance.state.get().workspace.workspaceID).toBe('card-a');
  });

  it('logs a pre:open handler that throws when a card opens its workspace, and the card opens it once the handler is gone', async () => {
    const { instance } = await mountForCards();
    await act(() =>
      instance.messaging.addMessage(
        responseOf('r-card', [previewCard({ workspace_id: 'card-workspace' })])
      )
    );
    const failure = new Error('Contract pre:open failure');
    const handler = vi.fn(() => {
      throw failure;
    });
    instance.on({ type: BusEventType.WORKSPACE_PRE_OPEN, handler });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await click(byRole('button', STRINGS.previewCard_viewDetails));
      await waitFor(() =>
        expect(error.mock.calls.some((call) => call.includes(failure))).toBe(
          true
        )
      );
    } finally {
      error.mockRestore();
    }
    expect(handler).toHaveBeenCalledTimes(1);
    expect(instance.state.get().workspace.isOpen).toBe(false);
    instance.off({ type: BusEventType.WORKSPACE_PRE_OPEN, handler });
    await click(byRole('button', STRINGS.previewCard_viewDetails));
    await waitFor(() =>
      expect(instance.state.get().workspace).toEqual(
        expect.objectContaining({
          isOpen: true,
          workspaceID: 'card-workspace',
        })
      )
    );
  });
});
