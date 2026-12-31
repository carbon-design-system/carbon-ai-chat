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

/** The scroll-to-bottom button goes a moment after the messages do. */
const REMOVAL_WAIT_MS = 500;
/** How long before the reset a clear can remove an element. */
const RECENT_MS = 100;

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
  let wasHydrated = store.getState().isHydrated;
  let focused: Element | null = null;
  let focusedAt = 0;
  return store.subscribe(() => {
    const { isHydrated } = store.getState();
    const isResetting = wasHydrated && !isHydrated;
    wasHydrated = isHydrated;
    // Elements are still in the page while the store notifies. A clear can
    // remove one just before it resets the chat, such as the stop button.
    const container = getContainer();
    const current = getDeepActiveElement();
    const now = performance.now();
    if (current && container && isUsableWithin(current, container)) {
      focused = current;
      focusedAt = now;
    } else if (current !== document.body || now - focusedAt > RECENT_MS) {
      focused = null;
    }
    if (!isResetting || !focused || !container) {
      return;
    }
    const cleared = focused;
    const { loadCount } = hydrationService;
    const deadline = now + REMOVAL_WAIT_MS;
    const checkFocus = () => {
      // A restart loads the chat again, which moves focus on its own.
      if (
        !store.getState().isHydrated ||
        hydrationService.loadCount !== loadCount
      ) {
        return;
      }
      const active = getDeepActiveElement();
      // An app's own control stays in the page after a clear, but loses its
      // slot, so it no longer renders. Not every browser blurs it.
      if (!isUsableWithin(cleared, container)) {
        if (!active || active === document.body || active === cleared) {
          requestFocus();
        }
      } else if (active === cleared && performance.now() < deadline) {
        requestAnimationFrame(checkFocus);
      }
    };
    requestAnimationFrame(checkFocus);
  });
}

export { watchClearedFocus };
