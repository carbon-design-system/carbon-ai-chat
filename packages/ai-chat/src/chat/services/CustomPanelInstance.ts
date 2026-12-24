/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import {
  CustomPanelConfigOptions,
  WorkspaceCustomPanelConfigOptions,
  CustomPanelInstance,
  CustomPanelOpenOptions,
  PanelType,
} from '../../types/instance/apiTypes';

import {
  BusEventType,
  BusEventWorkspacePreOpen,
} from '../../types/events/eventBusTypes';

import { ServiceManager } from '../../sdk/services/ServiceManager';

import { deepFreezeCopy } from '../../sdk/utils/lang/objectUtils';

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
  { fullMessage: Message; localMessageItem: LocalMessageItem }
>();

/**
 * Names the preview card that the next workspace open comes from. The card calls this just
 * before it opens the workspace, so only that open, and none from code, carries its IDs and
 * message. The open stores them only once `workspace:pre:open` accepts.
 */
function setWorkspaceCardSource(
  serviceManager: ServiceManager,
  fullMessage: Message,
  localMessageItem: LocalMessageItem
) {
  cardSources.set(serviceManager.store, { fullMessage, localMessageItem });
}

/** The values the chat stores for an open workspace. */
interface WorkspaceValues {
  workspaceID?: string;
  additionalData?: unknown;
  localMessageItem?: LocalMessageItem;
  fullMessage?: Message;
}

/** The IDs of the card that opened a workspace, and the restart they belong to. */
interface WorkspaceSource {
  messageID: string;
  itemID?: string;
  restartCount: number;
}

/** How the chat reports the default panel's post events. */
interface DefaultPanelEvents {
  /** The open state of a change whose post event waits for the panel's transition to end. */
  pending?: boolean;
  /** Reports whether the drawn panel runs a transition for a change to this open state. */
  willTransition?: (open: boolean) => boolean;
  /** The close a restart or a clear is running. A `close()` call meanwhile joins it, so `pre:close` fires once. */
  resetClose?: Promise<void>;
}

/** Keyed by the chat's store, like {@link cardSources}. */
const defaultPanelEvents = new WeakMap<object, DefaultPanelEvents>();

function defaultPanelEventsOf(serviceManager: ServiceManager) {
  let events = defaultPanelEvents.get(serviceManager.store);
  if (!events) {
    events = {};
    defaultPanelEvents.set(serviceManager.store, events);
  }
  return events;
}

/**
 * Sends the default panel's post event for a change that has finished. A close also puts back the default options,
 * here rather than when the panel's frame closes, so a panel closed while another covers it still gets them.
 */
function sendDefaultPanelPostEvent(
  serviceManager: ServiceManager,
  open: boolean
) {
  serviceManager.eventBus.notify(
    {
      type: open
        ? BusEventType.CUSTOM_PANEL_OPEN
        : BusEventType.CUSTOM_PANEL_CLOSE,
    },
    serviceManager.instance
  );
  if (!open) {
    serviceManager.store.dispatch(
      viewActions.setCustomPanelConfigOptions(
        DEFAULT_CUSTOM_PANEL_CONFIG_OPTIONS
      )
    );
  }
}

/** Sends the post event of a change still waiting for its transition, so a newer change never overtakes it. */
function settleDefaultPanelChange(serviceManager: ServiceManager) {
  const events = defaultPanelEventsOf(serviceManager);
  if (events.pending !== undefined) {
    const { pending } = events;
    events.pending = undefined;
    sendDefaultPanelPostEvent(serviceManager, pending);
  }
}

/**
 * Reports a real change of `customPanels.default.isOpen`. Its post event waits for the panel's transition to end, or
 * goes out now when no transition runs: no panel is drawn, the chat window is closed, animation is off, or another
 * panel covers this one.
 */
function reportDefaultPanelChange(
  serviceManager: ServiceManager,
  open: boolean
) {
  settleDefaultPanelChange(serviceManager);
  const events = defaultPanelEventsOf(serviceManager);
  if (events.willTransition?.(open)) {
    events.pending = open;
  } else {
    sendDefaultPanelPostEvent(serviceManager, open);
  }
}

/**
 * Called when the default panel's frame finishes opening or closing. Sends the post event of a waiting change once the
 * store shows it. A cover or uncover has no waiting change, so it sends nothing.
 */
function finishDefaultPanelTransition(serviceManager: ServiceManager) {
  const { pending } = defaultPanelEventsOf(serviceManager);
  if (
    pending !== undefined &&
    chatStore(serviceManager).getState().view.customPanelState.isOpen ===
      pending
  ) {
    settleDefaultPanelChange(serviceManager);
  }
}

/**
 * Lets the drawn panels say whether the default panel's frame runs a transition for a change. Returns the function
 * that stops it; a change still waiting then gets its post event at once. So does one still waiting when the chat
 * window closes, because hiding the frame cancels its animation and the end never comes.
 */
function watchDefaultPanelTransitions(
  serviceManager: ServiceManager,
  willTransition: (open: boolean) => boolean
) {
  const events = defaultPanelEventsOf(serviceManager);
  events.willTransition = willTransition;
  const store = chatStore(serviceManager);
  const unsubscribe = store.subscribe(() => {
    if (
      events.pending !== undefined &&
      !store.getState().view.persistedToBrowserStorage.viewState.mainWindow
    ) {
      settleDefaultPanelChange(serviceManager);
    }
  });
  return () => {
    unsubscribe();
    if (events.willTransition === willTransition) {
      events.willTransition = undefined;
      settleDefaultPanelChange(serviceManager);
    }
  };
}

/**
 * Closes the open default panel as cleanup a restart or a clear must finish. `customPanel:pre:close` still fires, but
 * its `cancel` is ignored and the wait ends after 5 seconds. `customPanel:close` follows once the panel closes.
 */
function closeDefaultPanelForReset(serviceManager: ServiceManager) {
  const events = defaultPanelEventsOf(serviceManager);
  events.resetClose ??= runDefaultPanelResetClose(serviceManager).finally(
    () => {
      events.resetClose = undefined;
    }
  );
  return events.resetClose;
}

async function runDefaultPanelResetClose(serviceManager: ServiceManager) {
  const store = chatStore(serviceManager);
  if (!store.getState().view.customPanelState.isOpen) {
    return;
  }
  settleDefaultPanelChange(serviceManager);
  await serviceManager.eventBus.gateForCleanup(
    { type: BusEventType.CUSTOM_PANEL_PRE_CLOSE },
    serviceManager.instance
  );
  if (store.getState().view.customPanelState.isOpen) {
    store.dispatch(viewActions.setCustomPanelOpen(false));
    reportDefaultPanelChange(serviceManager, false);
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
  // Counts history opens and closes, so an open still waiting on its pre event can tell a later close or open came.
  let historyMoves = 0;
  // The IDs of the card that opened the workspace, until it closes or the conversation restarts.
  let workspaceSource: WorkspaceSource;
  // The workspace close still running, if any. Closes run one at a time: a close or open that starts meanwhile waits
  // for it, so each workspace gets one `workspace:pre:close` and one `workspace:close`.
  let pendingWorkspaceClose: Promise<boolean> | undefined;

  /**
   * Takes the card that named itself for this open, if any: its IDs, with the public item ID, and the values it
   * would store.
   */
  function takeCardSource() {
    const card = cardSources.get(serviceManager.store);
    cardSources.delete(serviceManager.store);
    if (!card) {
      return undefined;
    }
    const itemID = serviceManager.publicStateService.messageItemIDOf(
      card.localMessageItem.ui_state.id
    );
    const source: WorkspaceSource = {
      messageID: card.fullMessage.id,
      ...(itemID && { itemID }),
      restartCount: serviceManager.restartCount,
    };
    return { source, card };
  }

  /** A workspace's card IDs for an event, unless a restart has removed that card. */
  function sourceIDs(source: WorkspaceSource | undefined) {
    if (source?.restartCount !== serviceManager.restartCount) {
      return undefined;
    }
    const { messageID, itemID } = source;
    return itemID ? { messageID, itemID } : { messageID };
  }

  /** The workspace values the chat holds now. */
  function storedWorkspaceValues(): WorkspaceValues {
    const { workspaceID, additionalData, localMessageItem, fullMessage } =
      chatStore(serviceManager).getState().view.workspacePanelState;
    return { workspaceID, additionalData, localMessageItem, fullMessage };
  }

  /**
   * Builds a workspace event's data: a frozen copy, so a handler's edit reaches neither the store nor an object the
   * host passed in.
   */
  function workspaceEventData(
    values: WorkspaceValues,
    source: WorkspaceSource | undefined
  ): BusEventWorkspacePreOpen['data'] {
    const data = {
      workspaceId: values.workspaceID,
      additionalData: values.additionalData,
      message: values.localMessageItem?.item,
      fullMessage: values.fullMessage,
      ...sourceIDs(source),
    } as BusEventWorkspacePreOpen['data'];
    return deepFreezeCopy(cloneDeep(data), data);
  }

  /**
   * Runs a workspace pre event. Resolves `true` when it accepts and `false` when a handler cancels it. A handler
   * failure rejects with the value the handler threw.
   */
  async function gateWorkspace(
    type: BusEventType.WORKSPACE_PRE_OPEN | BusEventType.WORKSPACE_PRE_CLOSE,
    data: BusEventWorkspacePreOpen['data']
  ) {
    const outcome = await serviceManager.eventBus.gate(
      { type, data },
      serviceManager.instance
    );
    if (outcome.kind === 'failed') {
      throw outcome.error;
    }
    return outcome.kind === 'accepted';
  }

  /**
   * Closes the open workspace. Resolves `false` when a `workspace:pre:close` handler cancels, leaving it open with its
   * ID and data, and `true` once it's closed or when nothing was open. A call while a close runs joins that close.
   */
  function closeWorkspace() {
    pendingWorkspaceClose ??= runWorkspaceClose().finally(() => {
      pendingWorkspaceClose = undefined;
    });
    return pendingWorkspaceClose;
  }

  async function runWorkspaceClose() {
    const store = chatStore(serviceManager);
    if (!store.getState().view.workspacePanelState.isOpen) {
      return true;
    }
    const data = workspaceEventData(storedWorkspaceValues(), workspaceSource);
    if (!(await gateWorkspace(BusEventType.WORKSPACE_PRE_CLOSE, data))) {
      return false;
    }
    store.dispatch(viewActions.setWorkspaceCustomPanelOpen(false));
    // An open that starts while this close runs waits for it, so no newer source is set by now.
    workspaceSource = undefined;
    serviceManager.eventBus.notify(
      { type: BusEventType.WORKSPACE_CLOSE, data },
      serviceManager.instance
    );
    return true;
  }

  /**
   * Opens the workspace. `workspace:pre:open` sees the proposed ID and data before anything changes. Only once it
   * accepts does an open workspace close, through its own `workspace:pre:close`, and the new values get stored.
   */
  async function openWorkspace(options: CustomPanelOpenOptions | undefined) {
    const resolvedOptions = (options ??
      defaultPanelOptions) as CustomPanelConfigOptions;
    const taken = takeCardSource();
    // A close still running finishes first, so its events come before this open's, and it doesn't close twice.
    // Its caller sees its outcome; this open goes on either way.
    await pendingWorkspaceClose?.catch(() => false);
    const { workspaceId, additionalData } = (options ??
      {}) as WorkspaceCustomPanelConfigOptions;
    // An ID or data in the options takes the place of the card's message, and code opens store an ID or data only
    // when they have one.
    let proposed: WorkspaceValues = {};
    if (workspaceId || additionalData) {
      proposed = { workspaceID: workspaceId, additionalData };
    } else if (taken) {
      proposed = {
        workspaceID: workspaceId,
        additionalData,
        localMessageItem: taken.card.localMessageItem,
        fullMessage: taken.card.fullMessage,
      };
    }
    if (
      !(await gateWorkspace(
        BusEventType.WORKSPACE_PRE_OPEN,
        workspaceEventData(proposed, taken?.source)
      ))
    ) {
      return;
    }
    const store = chatStore(serviceManager);
    // A close this open joined may have started before another open stored its workspace, so close until nothing is
    // open. Each workspace then gets its own `workspace:pre:close` and `workspace:close`.
    while (store.getState().view.workspacePanelState.isOpen) {
      if (!(await closeWorkspace())) {
        return;
      }
    }
    store.dispatch(viewActions.setWorkspacePanelData(proposed));
    workspaceSource = taken?.source;
    store.dispatch(
      viewActions.setWorkspaceCustomPanelConfigOptions(resolvedOptions)
    );
    store.dispatch(viewActions.setWorkspaceCustomPanelOpen(true));
    serviceManager.eventBus.notify(
      {
        type: BusEventType.WORKSPACE_OPEN,
        data: workspaceEventData(storedWorkspaceValues(), workspaceSource),
      },
      serviceManager.instance
    );
  }

  /**
   * Runs a default panel pre event. Resolves `true` when it accepts and `false` when a handler cancels it, or when a
   * restart or a clear ran while it waited. A handler failure rejects with the value the handler threw.
   */
  async function gateDefaultPanel(
    type:
      BusEventType.CUSTOM_PANEL_PRE_OPEN | BusEventType.CUSTOM_PANEL_PRE_CLOSE
  ) {
    const { restartCount } = serviceManager;
    const outcome = await serviceManager.eventBus.gate(
      { type },
      serviceManager.instance,
      () => serviceManager.restartCount === restartCount
    );
    if (outcome.kind === 'failed') {
      throw outcome.error;
    }
    return outcome.kind === 'accepted';
  }

  function isDefaultPanelOpen() {
    return chatStore(serviceManager).getState().view.customPanelState.isOpen;
  }

  /** Opens the default panel. Opening it while it's open only changes its options, with no events. */
  async function openDefaultPanel(options: CustomPanelOpenOptions | undefined) {
    const resolvedOptions = (options ??
      defaultPanelOptions) as CustomPanelConfigOptions;
    const { store } = serviceManager;
    if (!isDefaultPanelOpen()) {
      // A close still waiting for its transition reports before this open's pre event.
      settleDefaultPanelChange(serviceManager);
      if (!(await gateDefaultPanel(BusEventType.CUSTOM_PANEL_PRE_OPEN))) {
        return;
      }
    }
    if (isDefaultPanelOpen()) {
      store.dispatch(viewActions.setCustomPanelConfigOptions(resolvedOptions));
      return;
    }
    // Reports any change that started while the gate waited, before this open sets its options.
    settleDefaultPanelChange(serviceManager);
    store.dispatch(viewActions.setCustomPanelConfigOptions(resolvedOptions));
    store.dispatch(viewActions.setCustomPanelOpen(true));
    reportDefaultPanelChange(serviceManager, true);
  }

  /** Closes the default panel. Closing it while it's closed does nothing. */
  async function closeDefaultPanel() {
    if (!isDefaultPanelOpen()) {
      return;
    }
    const { resetClose } = defaultPanelEventsOf(serviceManager);
    if (resetClose) {
      await resetClose;
      return;
    }
    // An open still waiting for its transition reports before this close's pre event.
    settleDefaultPanelChange(serviceManager);
    if (
      !(await gateDefaultPanel(BusEventType.CUSTOM_PANEL_PRE_CLOSE)) ||
      !isDefaultPanelOpen()
    ) {
      return;
    }
    serviceManager.store.dispatch(viewActions.setCustomPanelOpen(false));
    reportDefaultPanelChange(serviceManager, false);
  }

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

      if (panelType === PanelType.WORKSPACE) {
        await openWorkspace(options);
        return;
      }
      await openDefaultPanel(options);
    },

    async close() {
      if (panelType === PanelType.WORKSPACE) {
        await closeWorkspace();
        return;
      }
      if (panelType === PanelType.HISTORY) {
        historyMoves += 1;
        serviceManager.store.dispatch(viewActions.setHistoryPanelOpen(false));
        return;
      }
      await closeDefaultPanel();
    },
  };

  if (hostElement) {
    customPanelInstance.hostElement = hostElement;
  }

  return Object.freeze(customPanelInstance);
}

export {
  closeDefaultPanelForReset,
  createCustomPanelInstance,
  type CustomPanelInstance,
  finishDefaultPanelTransition,
  setWorkspaceCardSource,
  watchDefaultPanelTransitions,
};
