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
  MessageResponseTypes,
  PanelType,
  type BusEventWorkspaceOpen,
  type ChatInstance,
  type PreviewCardItem,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  recordEvents,
  responseOf,
  textItem,
} from '../helpers/contract';

const STRINGS = {
  previewCard_viewDetails: 'Open host workspace',
  previewCard_viewing: 'Viewing host workspace',
};
const WORKSPACE_EVENTS = [
  BusEventType.WORKSPACE_PRE_OPEN,
  BusEventType.WORKSPACE_OPEN,
  BusEventType.WORKSPACE_PRE_CLOSE,
  BusEventType.WORKSPACE_CLOSE,
];
type SourceEvent = { type: BusEventType; data: BusEventWorkspaceOpen['data'] };

function previewCard(workspaceID: string): PreviewCardItem {
  return {
    response_type: MessageResponseTypes.PREVIEW_CARD,
    title: workspaceID || 'Untitled host card',
    workspace_id: workspaceID,
  };
}

async function mountForCards() {
  return contractChat({
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    strings: STRINGS,
  });
}

function publicCardID(instance: ChatInstance, messageID: string) {
  return instance.state
    .get()
    .messageItems.find(
      (entry) =>
        entry.messageID === messageID &&
        entry.item.response_type === MessageResponseTypes.PREVIEW_CARD
    )?.id;
}

function sourceTuple(event: SourceEvent) {
  return [
    event.type,
    event.data.workspaceId,
    event.data.messageID,
    event.data.itemID,
  ];
}

function expectCodeCycle(events: SourceEvent[], workspaceID: string) {
  expect(events.map(({ type, data }) => [type, data.workspaceId])).toEqual(
    WORKSPACE_EVENTS.map((type) => [type, workspaceID])
  );
  for (const { data } of events) {
    expect(data).not.toHaveProperty('messageID');
    expect(data).not.toHaveProperty('itemID');
  }
}

// @covers response-type.preview_card instance.messaging.addMessage
// @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
// @covers event.workspace:pre:open event.workspace:open
// @covers event.workspace:pre:close event.workspace:close state.messageItems
// @covers state.workspace.workspaceID config.strings

describe('public workspace source ownership', () => {
  contractSetup();

  it('keeps each card source through close, with the next card gating its open first', async () => {
    const { instance } = await mountForCards();
    await act(async () => {
      await instance.messaging.addMessage(
        responseOf('first-card-response', [
          textItem('A plan before its card'),
          previewCard('first-workspace'),
        ])
      );
      await instance.messaging.addMessage(
        responseOf('second-card-response', [previewCard('second-workspace')])
      );
    });
    const firstID = publicCardID(instance, 'first-card-response');
    const secondID = publicCardID(instance, 'second-card-response');
    expect(firstID).toEqual(expect.any(String));
    expect(secondID).toEqual(expect.any(String));
    expect(firstID).not.toBe(secondID);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    const buttons = allByRole('button', STRINGS.previewCard_viewDetails);
    expect(buttons).toHaveLength(2);
    await click(buttons[0]);
    await waitFor(() =>
      expect(events.types()).toEqual(WORKSPACE_EVENTS.slice(0, 2))
    );
    await click(buttons[1]);
    await waitFor(() => expect(events.types()).toHaveLength(6));
    await act(() =>
      instance.customPanels.getPanel(PanelType.WORKSPACE).close()
    );
    const first = ['first-workspace', 'first-card-response', firstID];
    const second = ['second-workspace', 'second-card-response', secondID];
    // The second card's pre:open runs before the first workspace closes.
    expect((events.events as SourceEvent[]).map(sourceTuple)).toEqual([
      [BusEventType.WORKSPACE_PRE_OPEN, ...first],
      [BusEventType.WORKSPACE_OPEN, ...first],
      [BusEventType.WORKSPACE_PRE_OPEN, ...second],
      [BusEventType.WORKSPACE_PRE_CLOSE, ...first],
      [BusEventType.WORKSPACE_CLOSE, ...first],
      [BusEventType.WORKSPACE_OPEN, ...second],
      [BusEventType.WORKSPACE_PRE_CLOSE, ...second],
      [BusEventType.WORKSPACE_CLOSE, ...second],
    ]);
    expect(instance.state.get().workspace.isOpen).toBe(false);
  });

  it("keeps the second card's source when its open starts while the first close waits on a handler", async () => {
    const { instance } = await mountForCards();
    await act(async () => {
      await instance.messaging.addMessage(
        responseOf('first-card-response', [previewCard('first-workspace')])
      );
      await instance.messaging.addMessage(
        responseOf('second-card-response', [previewCard('second-workspace')])
      );
    });
    const firstID = publicCardID(instance, 'first-card-response');
    const secondID = publicCardID(instance, 'second-card-response');
    const buttons = allByRole('button', STRINGS.previewCard_viewDetails);
    await click(buttons[0]);
    await waitFor(() =>
      expect(instance.state.get().workspace.isOpen).toBe(true)
    );
    let release: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = false;
    instance.on({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: async () => {
        if (!held) {
          held = true;
          await hold;
        }
      },
    });
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    const panel = instance.customPanels.getPanel(PanelType.WORKSPACE);

    let closing: Promise<void>;
    act(() => {
      closing = panel.close();
    });
    await click(buttons[1]);
    await act(async () => {
      release();
      await closing;
    });
    await waitFor(() =>
      expect(events.types()).toContain(BusEventType.WORKSPACE_OPEN)
    );
    await act(() => panel.close());

    const tuples = (events.events as SourceEvent[]).map(sourceTuple);
    const second = ['second-workspace', 'second-card-response', secondID];
    expect(tuples[0]).toEqual([
      BusEventType.WORKSPACE_PRE_CLOSE,
      'first-workspace',
      'first-card-response',
      firstID,
    ]);
    for (const type of [
      BusEventType.WORKSPACE_PRE_OPEN,
      BusEventType.WORKSPACE_OPEN,
    ]) {
      expect(tuples.filter(([eventType]) => eventType === type)).toEqual([
        [type, ...second],
      ]);
    }
    // The second workspace's own close still carries its card's IDs.
    expect(tuples[tuples.length - 1]).toEqual([
      BusEventType.WORKSPACE_CLOSE,
      ...second,
    ]);
  });

  it('omits source IDs for code opens both before cards and after a card closes', async () => {
    const { instance } = await mountForCards();
    const panel = instance.customPanels.getPanel(PanelType.WORKSPACE);
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await act(async () => {
      await panel.open({ workspaceId: 'initial-code' });
      await panel.close();
    });
    expectCodeCycle(events.events as SourceEvent[], 'initial-code');

    await act(() =>
      instance.messaging.addMessage(
        responseOf('card-before-code', [previewCard('card-workspace')])
      )
    );
    const itemID = publicCardID(instance, 'card-before-code');
    expect(itemID).toEqual(expect.any(String));
    events.clear();
    await click(byRole('button', STRINGS.previewCard_viewDetails));
    await waitFor(() =>
      expect(events.types()).toEqual(WORKSPACE_EVENTS.slice(0, 2))
    );
    expect(sourceTuple(events.events[1] as SourceEvent)).toEqual([
      BusEventType.WORKSPACE_OPEN,
      'card-workspace',
      'card-before-code',
      itemID,
    ]);
    await act(() => panel.close());
    events.clear();
    await act(async () => {
      await panel.open({ workspaceId: 'code-after-card' });
      await panel.close();
    });
    expectCodeCycle(events.events as SourceEvent[], 'code-after-card');
  });

  it('drops a blank card source when code replaces its open workspace', async () => {
    const { instance } = await mountForCards();
    await act(() =>
      instance.messaging.addMessage(
        responseOf('blank-card-response', [previewCard('')])
      )
    );
    const itemID = publicCardID(instance, 'blank-card-response');
    expect(itemID).toEqual(expect.any(String));
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    await click(byRole('button', STRINGS.previewCard_viewDetails));
    await waitFor(() =>
      expect(events.types()).toEqual(WORKSPACE_EVENTS.slice(0, 2))
    );
    expect((events.events as SourceEvent[]).map(sourceTuple)).toEqual(
      WORKSPACE_EVENTS.slice(0, 2).map((type) => [
        type,
        '',
        'blank-card-response',
        itemID,
      ])
    );
    events.clear();
    const panel = instance.customPanels.getPanel(PanelType.WORKSPACE);
    await act(async () => {
      await panel.open({ workspaceId: 'code-replaces-blank' });
      await panel.close();
    });
    const blank = ['', 'blank-card-response', itemID];
    const code = ['code-replaces-blank', undefined, undefined];
    expect((events.events as SourceEvent[]).map(sourceTuple)).toEqual([
      [BusEventType.WORKSPACE_PRE_OPEN, ...code],
      [BusEventType.WORKSPACE_PRE_CLOSE, ...blank],
      [BusEventType.WORKSPACE_CLOSE, ...blank],
      [BusEventType.WORKSPACE_OPEN, ...code],
      [BusEventType.WORKSPACE_PRE_CLOSE, ...code],
      [BusEventType.WORKSPACE_CLOSE, ...code],
    ]);
    for (const event of [0, 3, 4, 5].map((index) => events.events[index])) {
      expect((event as SourceEvent).data).not.toHaveProperty('messageID');
      expect((event as SourceEvent).data).not.toHaveProperty('itemID');
    }
  });

  // @covers instance.messaging.restartConversation event.restartConversation
  it('drops the card source after an awaited restart inside workspace pre:open', async () => {
    const { instance } = await mountForCards();
    await act(() =>
      instance.messaging.addMessage(
        responseOf('restart-card-response', [previewCard('restart-workspace')])
      )
    );
    const itemID = publicCardID(instance, 'restart-card-response');
    expect(itemID).toEqual(expect.any(String));
    const events = recordEvents(instance, WORKSPACE_EVENTS);
    instance.once({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: () => instance.messaging.restartConversation(),
    });
    await click(byRole('button', STRINGS.previewCard_viewDetails));
    await waitFor(() =>
      expect(events.types()).toEqual(WORKSPACE_EVENTS.slice(0, 2))
    );
    expect(sourceTuple(events.events[0] as SourceEvent)).toEqual([
      BusEventType.WORKSPACE_PRE_OPEN,
      'restart-workspace',
      'restart-card-response',
      itemID,
    ]);
    await act(() =>
      instance.customPanels.getPanel(PanelType.WORKSPACE).close()
    );
    expect(events.types()).toEqual(WORKSPACE_EVENTS);
    for (const { data } of events.events.slice(1) as SourceEvent[]) {
      expect(data).not.toHaveProperty('messageID');
      expect(data).not.toHaveProperty('itemID');
    }
    expect(instance.state.get().workspace.isOpen).toBe(false);
  });
});
