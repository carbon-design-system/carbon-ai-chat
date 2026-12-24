/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import isEqual from 'lodash-es/isEqual.js';
import {
  CustomPanelConfigOptions,
  WorkspaceCustomPanelConfigOptions,
  CustomPanelInstance,
  CustomPanelOpenOptions,
  PanelType,
} from '../../types/instance/apiTypes';

import { BusEventType } from '../../types/events/eventBusTypes';

import { ServiceManager } from '../../sdk/services/ServiceManager';

import {
  captureMessageEvent,
  eventLocalItems,
  watchPayloadEdits,
} from '../../sdk/utils/messageEventOwnership';

import { deepFreeze } from '../../sdk/utils/lang/objectUtils';
import { consoleError } from '../../sdk/utils/miscUtils';

import { Message } from '../../types/messaging/Messages';

import { LocalMessageItem } from '../../types/messaging/LocalMessageItem';

import { DEFAULT_CUSTOM_PANEL_CONFIG_OPTIONS, viewActions } from '../state';

import { chatStore } from './attachChatView';

/**
 * The preview card each chat is about to open its workspace from, until that open takes it.
 * Keyed by the chat's store, which every holder of the chat's service manager shares.
 */
const cardSources = new WeakMap<
  object,
  { messageID: string; localItemID: string }
>();

/**
 * Names the preview card that the next workspace open comes from. The card calls this just
 * before it opens the workspace, so only that open, and none from code, carries its IDs.
 */
function setWorkspaceCardSource(
  serviceManager: ServiceManager,
  fullMessage: Message,
  localMessageItem: LocalMessageItem
) {
  cardSources.set(serviceManager.store, {
    messageID: fullMessage.id,
    localItemID: localMessageItem.ui_state.id,
  });
}

/**
 * Closes the open workspace so another can open. A close handler that throws is logged, and the workspace closes
 * anyway, without its close event.
 */
async function closeWorkspaceForNext(
  close: () => Promise<void>,
  serviceManager: ServiceManager
) {
  try {
    await close();
  } catch (error) {
    consoleError(
      'A workspace close handler failed while another workspace was opening. The open workspace closes anyway.',
      error
    );
    serviceManager.store.dispatch(
      viewActions.setWorkspaceCustomPanelOpen(false)
    );
  }
}

/**
 * This function takes in the service manager to help create a custom panel instance. The panel instance is created
 * using a function instead of a class because a private property at runtime can still be accessible. The service
 * manager is passed in instead made a private property.
 */
function createCustomPanelInstance(
  panelType: PanelType,
  serviceManager: ServiceManager,
  defaultPanelOptions: CustomPanelOpenOptions = DEFAULT_CUSTOM_PANEL_CONFIG_OPTIONS
): CustomPanelInstance {
  let hostElement;
  let workspaceValues: { stored: unknown; working: unknown };
  // Counts history opens and closes, so an open still waiting on its pre event can tell a later close or open came.
  let historyMoves = 0;
  let workspaceMessages: {
    message: Message;
    localItem: LocalMessageItem;
    working: { message: Message; localItems: Record<string, LocalMessageItem> };
  };
  // The IDs of the card that opened the workspace, until it closes or the conversation restarts.
  let workspaceSource: {
    messageID: string;
    itemID?: string;
    restartCount: number;
  };

  /** Takes the card that named itself for this open, if any, with its public item ID. */
  function takeCardSource() {
    const card = cardSources.get(serviceManager.store);
    cardSources.delete(serviceManager.store);
    if (!card) {
      return undefined;
    }
    const itemID = serviceManager.publicStateService.messageItemIDOf(
      card.localItemID
    );
    return {
      messageID: card.messageID,
      ...(itemID && { itemID }),
      restartCount: serviceManager.restartCount,
    };
  }

  /** The workspace's card IDs for an event, unless a restart has removed that card. */
  function sourceIDs() {
    if (workspaceSource?.restartCount !== serviceManager.restartCount) {
      return undefined;
    }
    const { messageID, itemID } = workspaceSource;
    return itemID ? { messageID, itemID } : { messageID };
  }

  function captureWorkspaceEvent() {
    const store = chatStore(serviceManager);
    const { workspaceID, localMessageItem, fullMessage, additionalData } =
      store.getState().view.workspacePanelState;
    if (!workspaceValues || workspaceValues.stored !== additionalData) {
      workspaceValues = {
        stored: additionalData,
        working: cloneDeep(additionalData),
      };
    }
    if (
      fullMessage &&
      localMessageItem &&
      (workspaceMessages?.message !== fullMessage ||
        workspaceMessages?.localItem !== localMessageItem)
    ) {
      const working = cloneDeep({
        message: fullMessage,
        localItems: { [localMessageItem.ui_state.id]: localMessageItem },
      });
      if (Object.isFrozen(fullMessage)) {
        deepFreeze(working.message);
      }
      if (Object.isFrozen(localMessageItem.item)) {
        deepFreeze(working.localItems[localMessageItem.ui_state.id].item);
      }
      workspaceMessages = {
        message: fullMessage,
        localItem: localMessageItem,
        working,
      };
    }
    return {
      workspaceId: workspaceID,
      additionalData: workspaceValues.working,
      message:
        localMessageItem &&
        workspaceMessages?.working.localItems[localMessageItem.ui_state.id]
          ?.item,
      fullMessage: fullMessage && workspaceMessages?.working.message,
      ...sourceIDs(),
    };
  }

  async function fireWorkspaceEvent(
    type:
      | BusEventType.WORKSPACE_PRE_OPEN
      | BusEventType.WORKSPACE_OPEN
      | BusEventType.WORKSPACE_PRE_CLOSE
      | BusEventType.WORKSPACE_CLOSE,
    data: ReturnType<typeof captureWorkspaceEvent>
  ) {
    const store = chatStore(serviceManager);
    const { restartCount } = serviceManager;
    const before = store.getState().view.workspacePanelState;
    const working = data.additionalData;
    const messages = workspaceMessages;
    let messageEvent: ReturnType<typeof captureMessageEvent>;
    if (
      messages?.message &&
      messages.localItem &&
      data.fullMessage === messages.working.message &&
      store.getState().allMessagesByID[messages.message.id] === messages.message
    ) {
      const localItems = Object.fromEntries(
        Object.entries(store.getState().allMessageItemsByID).filter(
          ([, item]) => item?.fullMessageID === messages.message.id
        )
      );
      const workingItems = eventLocalItems(
        messages.message,
        messages.working.message,
        localItems
      );
      const selectedID = messages.localItem.ui_state.id;
      if (workingItems[selectedID]) {
        workingItems[selectedID].item =
          messages.working.localItems[selectedID].item;
      }
      messageEvent = captureMessageEvent(
        serviceManager,
        messages.message,
        localItems,
        {
          message: messages.working.message,
          localItems: workingItems,
        }
      );
    }
    const ownsData =
      workspaceValues?.working === working &&
      workspaceValues?.stored === before.additionalData;
    const checkEdits = watchPayloadEdits(serviceManager, type, data);
    try {
      await serviceManager.eventBus.fire(
        { type, data },
        serviceManager.instance
      );
    } finally {
      checkEdits();
      let current = store.getState().view.workspacePanelState;
      if (
        messageEvent &&
        store.getState().allMessagesByID[messages.message.id] ===
          messages.message &&
        restartCount === serviceManager.restartCount &&
        current.fullMessage === before.fullMessage &&
        current.localMessageItem === before.localMessageItem &&
        current.workspaceID === before.workspaceID
      ) {
        messageEvent.commit();
        const committedMessage =
          store.getState().allMessagesByID[messages.message.id];
        const committedLocalItem =
          store.getState().allMessageItemsByID[messages.localItem.ui_state.id];
        if (
          workspaceMessages === messages &&
          committedMessage &&
          committedLocalItem &&
          isEqual(committedMessage, messages.working.message) &&
          isEqual(
            committedLocalItem.item,
            messages.working.localItems[messages.localItem.ui_state.id].item
          )
        ) {
          messages.message = committedMessage;
          messages.localItem = committedLocalItem;
        }
      }
      current = store.getState().view.workspacePanelState;
      if (
        ownsData &&
        restartCount === serviceManager.restartCount &&
        current.additionalData === before.additionalData &&
        current.workspaceID === before.workspaceID &&
        current.fullMessage === before.fullMessage &&
        current.localMessageItem === before.localMessageItem &&
        (!isEqual(before.additionalData, working) ||
          (current.fullMessage &&
            messages === workspaceMessages &&
            (current.fullMessage !== messages.message ||
              current.localMessageItem !== messages.localItem)))
      ) {
        const action = viewActions.setWorkspacePanelData({
          workspaceID: current.workspaceID,
          localMessageItem:
            current.localMessageItem && messages === workspaceMessages
              ? messages.localItem
              : current.localMessageItem,
          fullMessage:
            current.fullMessage && messages === workspaceMessages
              ? messages.message
              : current.fullMessage,
          additionalData: working,
        });
        workspaceValues = { stored: action.additionalData, working };
        store.dispatch(action);
      }
    }
  }

  const panelActions = {
    [PanelType.WORKSPACE]: {
      setConfig: viewActions.setWorkspaceCustomPanelConfigOptions,
      setOpen: viewActions.setWorkspaceCustomPanelOpen,
    },
    [PanelType.DEFAULT]: {
      setConfig: viewActions.setCustomPanelConfigOptions,
      setOpen: viewActions.setCustomPanelOpen,
    },
    [PanelType.HISTORY]: {
      setOpen: viewActions.setHistoryPanelOpen,
    },
  } as const;

  const { setOpen } =
    panelActions[panelType] ?? panelActions[PanelType.DEFAULT];
  // The history panel's `open` returns before it would set options.
  const { setConfig } =
    panelType === PanelType.WORKSPACE
      ? panelActions[PanelType.WORKSPACE]
      : panelActions[PanelType.DEFAULT];

  const customPanelInstance: CustomPanelInstance = {
    async open(
      options?: CustomPanelOpenOptions | WorkspaceCustomPanelConfigOptions
    ) {
      // The history panel has no options to show, so it ignores them. It only draws with history on, so opening it
      // otherwise would report a panel nobody sees. Every history open, from code or the mobile menu, comes through
      // here, so its pre event gates them all.
      if (panelType === PanelType.HISTORY) {
        const historyStore = chatStore(serviceManager);
        const isOn = () =>
          Boolean(historyStore.getState().config.public.history?.isOn);
        if (!isOn()) {
          return;
        }
        // An open panel has nothing to open, so `pre:open` fires only when an open is coming.
        if (historyStore.getState().view.historyPanelState.isOpen) {
          return;
        }
        // A close, a newer open, or history turning off while the handlers run makes this open stale, so it opens
        // nothing.
        const move = ++historyMoves;
        const outcome = await serviceManager.eventBus.gate(
          { type: BusEventType.HISTORY_PANEL_PRE_OPEN },
          serviceManager.instance,
          () => move === historyMoves && isOn()
        );
        if (outcome.kind === 'failed') {
          throw outcome.error;
        }
        if (outcome.kind === 'accepted') {
          historyStore.dispatch(viewActions.setHistoryPanelOpen(true));
        }
        return;
      }

      const resolvedOptions = (options ??
        defaultPanelOptions) as CustomPanelConfigOptions;
      const store = chatStore(serviceManager);
      const source =
        panelType === PanelType.WORKSPACE ? takeCardSource() : undefined;

      // Finish closing the open workspace first: its close resets the workspace state, which would otherwise wipe
      // the ID and data stored below.
      if (
        panelType === PanelType.WORKSPACE &&
        store.getState().view.workspacePanelState.isOpen
      ) {
        await closeWorkspaceForNext(customPanelInstance.close, serviceManager);
      }

      // For workspace panels, extract and store workspaceId and additionalData if provided
      if (panelType === PanelType.WORKSPACE && options) {
        const workspaceOptions = options as WorkspaceCustomPanelConfigOptions;
        if (workspaceOptions.workspaceId || workspaceOptions.additionalData) {
          const action = viewActions.setWorkspacePanelData({
            workspaceID: workspaceOptions.workspaceId,
            additionalData: workspaceOptions.additionalData,
          });
          workspaceValues = {
            stored: action.additionalData,
            working: workspaceOptions.additionalData,
          };
          store.dispatch(action);
        }
      }

      // Fire pre-open event for workspace panel
      if (panelType === PanelType.WORKSPACE) {
        workspaceSource = source;
        await fireWorkspaceEvent(
          BusEventType.WORKSPACE_PRE_OPEN,
          captureWorkspaceEvent()
        );
      }

      store.dispatch(setConfig(resolvedOptions));
      store.dispatch(setOpen(true));

      // Fire open event for workspace panel
      if (panelType === PanelType.WORKSPACE) {
        await fireWorkspaceEvent(
          BusEventType.WORKSPACE_OPEN,
          captureWorkspaceEvent()
        );
      }
    },

    async close() {
      const { store } = serviceManager;

      if (panelType !== PanelType.WORKSPACE) {
        if (panelType === PanelType.HISTORY) {
          historyMoves += 1;
        }
        store.dispatch(setOpen(false));
        return;
      }
      // Capture state before closing; only an open workspace fires close events.
      let workspaceEventData;
      if (
        chatStore(serviceManager).getState().view.workspacePanelState.isOpen
      ) {
        workspaceEventData = captureWorkspaceEvent();
        await fireWorkspaceEvent(
          BusEventType.WORKSPACE_PRE_CLOSE,
          workspaceEventData
        );
      }

      store.dispatch(setOpen(false));
      // An open that starts while this close waits closes the workspace again first, and that close
      // queues behind this one's pre:close, so no newer source is set by now.
      workspaceSource = undefined;

      if (workspaceEventData) {
        await fireWorkspaceEvent(
          BusEventType.WORKSPACE_CLOSE,
          workspaceEventData
        );
      }
    },
  };

  if (hostElement) {
    customPanelInstance.hostElement = hostElement;
  }

  return Object.freeze(customPanelInstance);
}

export {
  closeWorkspaceForNext,
  createCustomPanelInstance,
  type CustomPanelInstance,
  setWorkspaceCardSource,
};
