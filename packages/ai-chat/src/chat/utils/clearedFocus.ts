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
 * Whether the element can have focus inside the container: it renders there,
 * following slots, and isn't in a part that is closing.
 */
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
  return store.subscribe(() => {
    const { isHydrated } = store.getState();
    const isResetting = wasHydrated && !isHydrated;
    wasHydrated = isHydrated;
    if (!isResetting) {
      return;
    }
    // The messages are still in the page while the store notifies.
    const container = getContainer();
    const focused = getDeepActiveElement();
    if (!focused || !container || !isUsableWithin(focused, container)) {
      return;
    }
    const { loadCount } = hydrationService;
    requestAnimationFrame(() => {
      // An app's own control stays in the page after a clear, but loses its
      // slot, so it no longer renders. Not every browser blurs it.
      const active = getDeepActiveElement();
      const isFocusLost =
        !active ||
        active === document.body ||
        (active === focused && !isUsableWithin(focused, container));
      // A restart loads the chat again, which moves focus on its own.
      const wasCleared =
        store.getState().isHydrated && hydrationService.loadCount === loadCount;
      if (isFocusLost && wasCleared) {
        requestFocus();
      }
    });
  });
}

export { watchClearedFocus };
