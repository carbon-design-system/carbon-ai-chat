/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import { allByRole, click } from '../../contract/helpers/dom';
import { setWorkspaceCardSource } from '../../../src/chat/services/CustomPanelInstance';
import { resolvablePromise } from '../../../src/sdk/utils/resolvablePromise';
import { viewActions } from '../../../src/chat/state';
import { BusEventType } from '../../../src/types/events/eventBusTypes';
import { PanelType, ViewType } from '../../../src/types/instance/apiTypes';
import {
  MessageResponseTypes,
  type PreviewCardItem,
} from '../../../src/types/messaging/Messages';
import {
  createBaseConfig,
  renderChatAndGetInstanceWithStore,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

const WORKSPACE_EVENTS = [
  BusEventType.WORKSPACE_PRE_OPEN,
  BusEventType.WORKSPACE_OPEN,
  BusEventType.WORKSPACE_PRE_CLOSE,
  BusEventType.WORKSPACE_CLOSE,
] as const;

function previewCard(
  workspaceID: string,
  additionalData?: unknown
): PreviewCardItem {
  return {
    response_type: MessageResponseTypes.PREVIEW_CARD,
    title: workspaceID || 'Untitled',
    workspace_id: workspaceID,
    ...(additionalData !== undefined && { additional_data: additionalData }),
  };
}

const card = previewCard('plan-workspace', { step: 1 });

/**
 * A chat with three cards, recording each workspace event's data: `plan` (a text item, then
 * `card`), `other` (a second card), and `blank` (a card with no workspace ID or data).
 */
async function chatWithCards() {
  const chat = await renderChatAndGetInstanceWithStore(createBaseConfig());
  const events: Record<string, any> = {};
  const log: any[] = [];
  WORKSPACE_EVENTS.forEach((type) =>
    chat.instance.on({
      type,
      handler: (event: any) => {
        events[type] = { ...event.data };
        log.push({ type, ...event.data });
      },
    })
  );
  await act(async () => {
    await chat.instance.messaging.addMessage({
      id: 'plan',
      output: {
        generic: [
          { response_type: MessageResponseTypes.TEXT, text: 'Here is a plan.' },
          card,
        ],
      },
    });
    await chat.instance.messaging.addMessage({
      id: 'other',
      output: { generic: [previewCard('other-workspace')] },
    });
    await chat.instance.messaging.addMessage({
      id: 'blank',
      output: { generic: [previewCard('')] },
    });
  });
  return { ...chat, events, log };
}

/**
 * Opens the workspace with a message card's data and IDs. Unlike the card's button, which
 * closes an open workspace first, it stores them before `open` closes one.
 */
async function openFromCard(
  {
    store,
    serviceManager,
    instance,
  }: Awaited<ReturnType<typeof chatWithCards>>,
  messageID: string
) {
  const state = store.getState();
  const fullMessage = state.allMessagesByID[messageID];
  const localItem = Object.values(state.allMessageItemsByID).find(
    (item) =>
      item.fullMessageID === messageID &&
      item.item.response_type === MessageResponseTypes.PREVIEW_CARD
  );
  const { workspace_id, additional_data } = localItem.item as PreviewCardItem;
  store.dispatch(
    viewActions.setWorkspacePanelData({
      workspaceID: workspace_id,
      localMessageItem: localItem,
      fullMessage,
      additionalData: additional_data,
    })
  );
  setWorkspaceCardSource(serviceManager, fullMessage, localItem);
  await act(async () => {
    await instance.customPanels.getPanel(PanelType.WORKSPACE).open({
      workspaceId: workspace_id,
      additionalData: additional_data,
    });
  });
}

function expectNoIDs(data: object) {
  expect(data).not.toHaveProperty('messageID');
  expect(data).not.toHaveProperty('itemID');
}

describe('workspace event message and item IDs', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('gives each workspace event from a preview card the IDs of its message and item', async () => {
    const chat = await chatWithCards();
    await openFromCard(chat, 'plan');
    await act(async () => {
      await chat.instance.customPanels.getPanel(PanelType.WORKSPACE).close();
    });

    const cardEntry = chat.instance
      .getState()
      .messageItems.find(
        (entry) =>
          entry.messageID === 'plan' &&
          entry.item.response_type === MessageResponseTypes.PREVIEW_CARD
      );
    expect(cardEntry.id).toBe('plan:i:1');
    WORKSPACE_EVENTS.forEach((type) => {
      expect({ type, ...chat.events[type] }).toMatchObject({
        type,
        workspaceId: card.workspace_id,
        messageID: 'plan',
        itemID: cardEntry.id,
      });
    });
  });

  it('gives no IDs to a workspace that code opened', async () => {
    const chat = await chatWithCards();
    const panel = chat.instance.customPanels.getPanel(PanelType.WORKSPACE);
    await act(async () => {
      await panel.open({ workspaceId: 'from-code' });
      await panel.close();
    });

    WORKSPACE_EVENTS.forEach((type) => {
      expect(chat.events[type]).toMatchObject({ workspaceId: 'from-code' });
      expectNoIDs(chat.events[type]);
    });
  });

  it('drops the IDs once the workspace from a card closes', async () => {
    const chat = await chatWithCards();
    await openFromCard(chat, 'plan');
    const panel = chat.instance.customPanels.getPanel(PanelType.WORKSPACE);
    await act(async () => {
      await panel.close();
      await panel.open({ workspaceId: 'from-code' });
    });

    expect(chat.events[BusEventType.WORKSPACE_OPEN]).toMatchObject({
      workspaceId: 'from-code',
    });
    expectNoIDs(chat.events[BusEventType.WORKSPACE_OPEN]);
  });

  it("doesn't give a card's IDs to a code open while that card's message stays in the workspace state", async () => {
    const chat = await chatWithCards();
    // With no workspace ID or data, the card's open leaves its message in the workspace state.
    await openFromCard(chat, 'blank');
    expect(chat.store.getState().view.workspacePanelState.fullMessage?.id).toBe(
      'blank'
    );
    const panel = chat.instance.customPanels.getPanel(PanelType.WORKSPACE);
    chat.log.length = 0;
    await act(async () => {
      await panel.open({ workspaceId: 'from-code' });
    });
    const opens = chat.log.filter(
      (event) =>
        event.type === BusEventType.WORKSPACE_PRE_OPEN ||
        event.type === BusEventType.WORKSPACE_OPEN
    );
    expect(opens).toHaveLength(2);
    opens.forEach(expectNoIDs);

    chat.log.length = 0;
    await act(async () => {
      await panel.close();
    });
    expect(chat.log).toHaveLength(2);
    chat.log.forEach(expectNoIDs);
  });

  it('drops the IDs after the conversation restarts', async () => {
    const chat = await chatWithCards();
    // A restart resets the workspace state, so a workspace closed after it fires no
    // events. Restart while the card's workspace opens instead: the open finishes
    // after the restart, and every event from then on must drop the card's IDs.
    chat.instance.once({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: () => chat.instance.messaging.restartConversation(),
    });
    await openFromCard(chat, 'plan');
    expect(chat.log.map(({ type }) => type)).toEqual([
      BusEventType.WORKSPACE_PRE_OPEN,
      BusEventType.WORKSPACE_OPEN,
    ]);
    expect(chat.log[0]).toMatchObject({ messageID: 'plan' });
    expectNoIDs(chat.log[1]);

    chat.log.length = 0;
    await act(async () => {
      await chat.instance.customPanels.getPanel(PanelType.WORKSPACE).close();
    });

    expect(chat.log.map(({ type }) => type)).toEqual([
      BusEventType.WORKSPACE_PRE_CLOSE,
      BusEventType.WORKSPACE_CLOSE,
    ]);
    chat.log.forEach(expectNoIDs);
  });

  it("gives a second card's open its own IDs while the first card's workspace closes", async () => {
    const chat = await chatWithCards();
    await openFromCard(chat, 'plan');
    chat.log.length = 0;
    await openFromCard(chat, 'other');

    // The first workspace's close events keep the first card's IDs, and the second
    // card's open events get its own.
    const ids = (type: string) =>
      chat.log
        .filter((event) => event.type === type)
        .map(({ messageID, itemID }) => ({ messageID, itemID }));
    const other = { messageID: 'other', itemID: 'other:i:0' };
    const plan = { messageID: 'plan', itemID: 'plan:i:1' };
    expect(ids(BusEventType.WORKSPACE_PRE_CLOSE)).toEqual([plan]);
    expect(ids(BusEventType.WORKSPACE_CLOSE)).toEqual([plan]);
    expect(ids(BusEventType.WORKSPACE_PRE_OPEN)).toEqual([other]);
    expect(ids(BusEventType.WORKSPACE_OPEN)).toEqual([other]);
  });

  it("keeps the second card's IDs when its open starts while the first close waits on a handler", async () => {
    const chat = await chatWithCards();
    await openFromCard(chat, 'plan');
    const hold = resolvablePromise<void>();
    let held = false;
    chat.instance.on({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: async () => {
        if (!held) {
          held = true;
          await hold;
        }
      },
    });
    chat.log.length = 0;
    const panel = chat.instance.customPanels.getPanel(PanelType.WORKSPACE);

    const closing = panel.close();
    const opening = openFromCard(chat, 'other');
    hold.doResolve();
    await closing;
    await opening;
    await act(async () => {
      await panel.close();
    });

    const ids = (type: string) =>
      chat.log
        .filter((event) => event.type === type)
        .map(({ messageID, itemID }) => ({ messageID, itemID }));
    const other = { messageID: 'other', itemID: 'other:i:0' };
    const plan = { messageID: 'plan', itemID: 'plan:i:1' };
    expect(ids(BusEventType.WORKSPACE_PRE_OPEN)).toEqual([other]);
    expect(ids(BusEventType.WORKSPACE_OPEN)).toEqual([other]);
    // The second workspace's own close still carries its card's IDs.
    expect(ids(BusEventType.WORKSPACE_CLOSE).slice(-1)).toEqual([other]);
    expect(ids(BusEventType.WORKSPACE_CLOSE)[0]).toEqual(plan);
  });

  it("closes the open workspace with its card's IDs when another card's button opens its own", async () => {
    const chat = await chatWithCards();
    await act(async () => {
      await chat.instance.changeView(ViewType.MAIN_WINDOW);
    });
    const viewDetails = () => allByRole('button', 'View details');
    await waitFor(() => expect(viewDetails()).toHaveLength(3));
    const [planButton, otherButton] = viewDetails();
    await click(planButton);
    await waitFor(() => expect(chat.log).toHaveLength(2));
    chat.log.length = 0;
    await click(otherButton);
    await waitFor(() => expect(chat.log).toHaveLength(4));

    // The close events carry the first card's workspace as well as its IDs, so the
    // button closed it before it stored the second card's data.
    expect(
      chat.log.map(({ type, workspaceId, messageID, itemID }) => [
        type,
        workspaceId,
        messageID,
        itemID,
      ])
    ).toEqual([
      [BusEventType.WORKSPACE_PRE_CLOSE, 'plan-workspace', 'plan', 'plan:i:1'],
      [BusEventType.WORKSPACE_CLOSE, 'plan-workspace', 'plan', 'plan:i:1'],
      [
        BusEventType.WORKSPACE_PRE_OPEN,
        'other-workspace',
        'other',
        'other:i:0',
      ],
      [BusEventType.WORKSPACE_OPEN, 'other-workspace', 'other', 'other:i:0'],
    ]);
  });
});
