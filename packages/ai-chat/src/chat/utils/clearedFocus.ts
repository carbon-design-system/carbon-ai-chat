/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ServiceManager } from '../../sdk/services/ServiceManager';
import { chatStore } from '../services/attachChatView';
import { getDeepActiveElement } from './domUtils';

/**
 * The scroll-to-bottom button goes about 200 ms after the messages. Wait for
 * both: a long task can use up the time, and a fast display the frames.
 */
const REMOVAL_FRAMES = 60;
const REMOVAL_MS = 500;

/** Whether the element renders inside the container, following slots, and isn't inert. */
function isUsableWithin(element: Element, container: Element): boolean {
  let node: Node | null = element;
  while (node && node !== container) {
    if (node instanceof HTMLElement && node.inert) {
      return false;
    }
    node =
      (node instanceof Element && node.assignedSlot) ||
      (node instanceof ShadowRoot ? node.host : node.parentNode);
  }
  return node === container;
}

/**
 * Clearing the conversation leaves focus alone, unless it removes the focused
 * element, with the messages or an open workspace. Then this asks for focus,
 * so a keyboard user doesn't start over at the top of the page.
 *
 * @returns A function that stops watching.
 */
function watchClearedFocus(
  manager: ServiceManager,
  getContainer: () => Element | undefined,
  requestFocus: () => void
): () => void {
  const store = chatStore(manager);
  const { hydrationService } = manager;
  let wasRestarting = store.getState().isRestarting;
  let isStopped = false;
  const unsubscribe = store.subscribe(() => {
    const { isRestarting } = store.getState();
    const isStarting = isRestarting && !wasRestarting;
    wasRestarting = isRestarting;
    // Nothing has been removed yet when a clear starts.
    const container = getContainer();
    const focused = getDeepActiveElement();
    if (
      !isStarting ||
      !focused ||
      !container ||
      !isUsableWithin(focused, container)
    ) {
      return;
    }
    const { loadCount } = hydrationService;
    let framesLeft = REMOVAL_FRAMES;
    const deadline = performance.now() + REMOVAL_MS;
    const checkFocus = () => {
      // A restart loads the chat again, which moves focus on its own.
      if (isStopped || hydrationService.loadCount !== loadCount) {
        return;
      }
      const state = store.getState();
      const active = getDeepActiveElement();
      // An app's own control stays in the page after a clear, but loses its
      // slot, so it no longer renders. Not every browser blurs it.
      const isRemoved = !isUsableWithin(focused, container);
      if (
        state.isRestarting ||
        (!isRemoved &&
          active === focused &&
          (framesLeft-- > 0 || performance.now() < deadline))
      ) {
        requestAnimationFrame(checkFocus);
        return;
      }
      const isLost = !active || active === document.body || active === focused;
      if (isRemoved && state.isHydrated && isLost) {
        requestFocus();
      }
    };
    requestAnimationFrame(checkFocus);
  });
  return () => {
    isStopped = true;
    unsubscribe();
  };
}

export { watchClearedFocus };
