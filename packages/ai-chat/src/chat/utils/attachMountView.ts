/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { setVarsForSelector } from '@carbon/ai-chat-components/es/globals/utils/dynamic-css-var-sheet.js';

import type { ServiceManager } from '../../sdk/services/ServiceManager.js';
import { slotSource } from '../../sdk/services/slotTracking.js';
import { viewActions } from '../state/index.js';
import { ChatMountState } from '../services/chatMountState.js';
import { createViewBindings } from '../services/createViewBindings.js';
import { ExtensionHosts } from '../services/extensionHosts.js';
import { ThemeWatcherService } from '../services/ThemeWatcherService.js';
import { chatStore } from '../services/attachChatView.js';
import { getWindowSize } from './windowSize.js';
import type { HostPlacement } from './placeHosts.js';

let bootContainerRulesInstalled = false;

/**
 * Installs the boot container's size rules on the shared dynamic stylesheet.
 * The container fills the host element when there is one, and otherwise stays
 * 0×0 until the chat floats out.
 */
function ensureBootContainerStyleRules(): void {
  if (bootContainerRulesInstalled) {
    return;
  }
  setVarsForSelector('.cds-aichat--boot-container--filled', {
    width: '100% !important',
    height: '100% !important',
  });
  setVarsForSelector('.cds-aichat--boot-container--collapsed', {
    width: '0 !important',
    height: '0 !important',
  });
  bootContainerRulesInstalled = true;
}

interface MountViewOptions {
  serviceManager: ServiceManager;
  /** The chat element whose shadow root holds the app. */
  chatElement: HTMLElement;
  /**
   * Where extension content goes. Without it, content goes in
   * `chatElement`'s light DOM.
   */
  placement?: HostPlacement;
  /** The element React renders into, inside the chat element's shadow root. */
  renderTarget: HTMLElement;
  /** The host's element, when the chat renders into one rather than floating. */
  customHostElement?: HTMLElement;
  /** Whether request footers are collected; asked on each footer event. */
  isRequestFooterEnabled: () => boolean;
}

/** What one mounted view adds to a running chat, and how to take it away. */
interface MountView {
  readonly viewState: ChatMountState;
  readonly hosts: ExtensionHosts;
  /** Starts announcing into a region in `root`. Call once the app can render. */
  connectAnnouncer(root: ShadowRoot): void;
  /**
   * Takes the view off the chat. Window listeners, extension hosts, the
   * announcer, and the view state stop first; then `unmountApp` runs; then
   * the view's ports and the theme watcher detach. The theme watcher stops
   * even if a step before it throws. Repeat-safe.
   */
  detach(unmountApp?: () => void): void;
}

/**
 * Attaches a mounted view to a running chat: the view state, the theme
 * watcher, the view's ports, the extension hosts, and the window listeners.
 * The chat itself needs none of them; a chat `createChatSDK` starts runs
 * without.
 */
function attachMountView({
  serviceManager,
  chatElement,
  placement,
  renderTarget,
  customHostElement,
  isRequestFooterEnabled,
}: MountViewOptions): MountView {
  ensureBootContainerStyleRules();
  renderTarget.classList.add('cds-aichat--boot-container');
  renderTarget.classList.toggle(
    'cds-aichat--boot-container--filled',
    Boolean(customHostElement)
  );
  renderTarget.classList.toggle(
    'cds-aichat--boot-container--collapsed',
    !customHostElement
  );

  // Each step's undo, newest first, so a throw part way undoes what started.
  const undo: Array<() => void> = [];
  const viewState = new ChatMountState(
    serviceManager,
    getWindowSize(),
    customHostElement
  );
  let themeWatcher: ThemeWatcherService;
  let detachBindings: () => void;
  let hosts: ExtensionHosts;
  let removeWindowListeners: () => void;
  try {
    viewState.connect();
    undo.unshift(() => viewState.disconnect());
    themeWatcher = new ThemeWatcherService(
      chatStore(serviceManager),
      renderTarget
    );
    themeWatcher.connect();
    undo.unshift(() => themeWatcher.disconnect());
    // Before the host's callbacks and the initial view change, which both may
    // change the view before the shell renders.
    detachBindings = serviceManager.view.attach(createViewBindings(viewState));
    undo.unshift(detachBindings);
    hosts = new ExtensionHosts(
      slotSource(serviceManager),
      chatElement,
      serviceManager.store,
      isRequestFooterEnabled,
      placement
    );
    hosts.connect();
    undo.unshift(() => hosts.disconnect());
    removeWindowListeners = listenToWindow(viewState);
  } catch (error) {
    undo.forEach((step) => step());
    throw error;
  }

  let announcerRegion: HTMLDivElement | undefined;
  let detached = false;
  return {
    viewState,
    hosts,
    connectAnnouncer(root) {
      if (detached || announcerRegion) {
        return;
      }
      announcerRegion = document.createElement('div');
      announcerRegion.className =
        'cds-aichat--visually-hidden cds-aichat--aria-announcer';
      // Outside the React target: a renderer can clear its subtree on unmount.
      root.appendChild(announcerRegion);
      viewState.announcer.connect(announcerRegion);
    },
    detach(unmountApp) {
      if (detached) {
        return;
      }
      detached = true;
      try {
        removeWindowListeners();
        hosts.disconnect();
        viewState.announcer.disconnect();
        announcerRegion?.remove();
        viewState.disconnect();
        unmountApp?.();
        detachBindings();
      } finally {
        // Stopped here so a step above that throws can't leave it watching.
        themeWatcher.disconnect();
      }
    },
  };
}

/** Feeds window size to the view state and page visibility to the store. */
function listenToWindow(viewState: ChatMountState) {
  const { serviceManager } = viewState;
  const onResize = () => {
    viewState.setWindowSize(getWindowSize());
  };
  const onVisibilityChange = () => {
    serviceManager.store.dispatch(
      viewActions.setIsBrowserPageVisible(
        document.visibilityState === 'visible'
      )
    );
  };
  // Held here: the release runs a microtask after disconnect, and a closing
  // page (or test environment) may have dropped its globals by then.
  const view = window;
  const doc = document;
  view.addEventListener('resize', onResize);
  doc.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    view.removeEventListener('resize', onResize);
    doc.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

export { attachMountView };
export type { MountView };
