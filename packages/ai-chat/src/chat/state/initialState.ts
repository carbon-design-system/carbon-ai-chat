/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { PublicConfig } from '../../types/config/PublicConfig';
import type { DerivedConfig } from '../../types/state/AppConfig';
import { createDerivedConfig } from '../utils/appConfig';
import type { SavedSessionSource } from '../../sdk/store/doCreateStore';
import { MainWindowOpenReason } from '../../types/events/eventBusTypes';
import type { ViewState } from '../../types/instance/apiTypes';
import type {
  ViewPartitionState,
  ViewPersistedState,
} from '../../types/state/ViewPartitionState';
import {
  DEFAULT_CITATION_PANEL_STATE,
  DEFAULT_CUSTOM_PANEL_STATE,
  DEFAULT_HISTORY_PANEL_STATE,
  DEFAULT_IFRAME_PANEL_STATE,
  DEFAULT_MESSAGE_PANEL_STATE,
  DEFAULT_WORKSPACE_PANEL_STATE,
  VIEW_STATE_ALL_CLOSED,
  VIEW_STATE_LAUNCHER_OPEN,
  VIEW_STATE_MAIN_WINDOW_OPEN,
} from './defaults';
import { createDefaultViewPersistedState } from './persisted';

/**
 * Restores the saved view half over the defaults: each field the saved value
 * gives wins, and the defaults fill the rest. The window state the chat opens
 * to is the target (see {@link chooseInitialTarget}); the stored one starts
 * closed until that change runs.
 */
function restoreViewPersistedState(
  saved: Partial<ViewPersistedState>
): ViewPersistedState {
  const defaults = createDefaultViewPersistedState();
  return {
    ...defaults,
    ...saved,
    viewState: { ...VIEW_STATE_ALL_CLOSED },
    // A restored session never restores an expanded launcher or a pending call
    // to action, whichever source it came from.
    launcherIsExpanded: false,
    launcherShouldStartCallToActionCounterIfEnabled: false,
    disclaimersAccepted: {
      ...defaults.disclaimersAccepted,
      ...saved.disclaimersAccepted,
    },
    homeScreenState: {
      ...defaults.homeScreenState,
      ...saved.homeScreenState,
    },
  };
}

/** The view half of a saved session, and where the session came from. */
interface SavedViewHalf {
  state: Partial<ViewPersistedState>;
  source: SavedSessionSource;
}

/**
 * The view the first view change opens to, and why the main window opens. A
 * saved view wins; otherwise openChatByDefault opens the main window;
 * otherwise the launcher shows.
 */
function chooseInitialTarget(
  config: PublicConfig,
  saved: SavedViewHalf | null
): { view: ViewState; openReason?: MainWindowOpenReason } {
  if (saved?.state.viewState !== undefined) {
    return {
      view: saved.state.viewState,
      openReason:
        saved.source === 'host'
          ? MainWindowOpenReason.INITIAL_STATE
          : MainWindowOpenReason.SESSION_HISTORY,
    };
  }
  return config.openChatByDefault
    ? {
        view: VIEW_STATE_MAIN_WINDOW_OPEN,
        openReason: MainWindowOpenReason.OPEN_BY_DEFAULT,
      }
    : { view: VIEW_STATE_LAUNCHER_OPEN };
}

/**
 * The view partition's first value, from the host's config and the saved view
 * half, if a session was saved. Boot passes the values it already derived from
 * the config, so they're computed once.
 */
function createInitialViewState(
  config: PublicConfig,
  saved: SavedViewHalf | null,
  derivedConfig: DerivedConfig = createDerivedConfig(config)
): ViewPartitionState {
  const persistedToBrowserStorage = saved
    ? restoreViewPersistedState(saved.state)
    : createDefaultViewPersistedState();
  const target = chooseInitialTarget(config, saved);
  if (typeof config.launcher?.showUnreadIndicator === 'boolean') {
    persistedToBrowserStorage.showUnreadIndicator =
      config.launcher.showUnreadIndicator;
  }

  return {
    catastrophicErrorType: undefined,
    catastrophicErrorPanelState: undefined,
    ...createMountViewState(config),
    initialViewChangeComplete: false,
    targetViewState: target.view,
    targetOpenReason: target.openReason,
    isBrowserPageVisible: true,
    prompt: null,
    messageItemFlags: {},

    // Set from the `markdown` prop; `undefined` when the host omits it.
    markdownConfig: undefined,
    derivedConfig,

    isMessageLoadingCounter: 0,
    isMessageLoadingText: undefined,
    isHydratingCounter: 0,
    numUnreadMessages: 0,

    persistedToBrowserStorage,
  };
}

/** The view fields that belong to one mount, not the chat. */
type MountViewState = Pick<
  ViewPartitionState,
  | 'iFramePanelState'
  | 'viewSourcePanelState'
  | 'customPanelState'
  | 'workspacePanelState'
  | 'historyPanelState'
  | 'responsePanelState'
  | 'chatWidthBreakpoint'
  | 'chatWidth'
  | 'chatHeight'
  | 'viewChanging'
  | 'showNonHeaderBackgroundCover'
  | 'suspendScrollDetection'
  | 'announceMessage'
>;

/**
 * The view fields a mount starts with: closed panels, nothing measured, and
 * nothing to announce. A reused chat gets them again for each new mount,
 * since a panel's content and the sizes belonged to the mount that left.
 */
function createMountViewState(config: PublicConfig): MountViewState {
  return {
    iFramePanelState: DEFAULT_IFRAME_PANEL_STATE,
    viewSourcePanelState: DEFAULT_CITATION_PANEL_STATE,
    customPanelState: DEFAULT_CUSTOM_PANEL_STATE,
    workspacePanelState: DEFAULT_WORKSPACE_PANEL_STATE,
    historyPanelState: {
      ...DEFAULT_HISTORY_PANEL_STATE,
      // If startClosed is true, start closed everywhere
      // Otherwise, start open (will be adjusted by mobile detection)
      isOpen: config.history?.startClosed ? false : true,
    },
    responsePanelState: DEFAULT_MESSAGE_PANEL_STATE,
    chatWidthBreakpoint: null,
    chatWidth: null,
    chatHeight: null,
    viewChanging: false,
    showNonHeaderBackgroundCover: false,
    suspendScrollDetection: false,
    announceMessage: undefined,
  };
}

export { createInitialViewState, createMountViewState };
export type { SavedViewHalf };
export type { MountViewState };
