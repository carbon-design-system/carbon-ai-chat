/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html } from 'lit';
import { property } from 'lit/decorators.js';
import '@carbon/web-components/es/components/button/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import '@carbon/web-components/es/components/overflow-menu/index.js';
import '@carbon/web-components/es/components/menu/index.js';
import type { Action } from '../aichat-toolbar/aichat-toolbar.js';
import { prefix } from '../../globals/settings.js';
import { tryFocus, walkComposedTree } from '../../globals/utils/focus-utils.js';
import { isDirectionRTL } from '../../globals/utils/rtl-utils.js';
import styles from './aichat-chat-header.scss?lit';

/**
 * Chat Header component that wraps the Toolbar component.
 * Provides a consistent header for chat interfaces with support for
 * navigation, title, actions, and decorators (like AI labels).
 *
 * @element cds-aichat-chat-header
 * @slot navigation - Navigation controls, such as a back button or an overflow menu.
 * @slot title - The title. Slot a cds-aichat-truncated-text to truncate it to one line with a tooltip.
 * @slot decorator - Decorative elements like AI labels
 * @slot fixed-actions - Actions that never overflow (allows passing custom components)
 */
class CdsAiChatChatHeader extends LitElement {
  static get is() {
    return `${prefix}-aichat-chat-header`;
  }

  static styles = styles;

  /**
   * Whether the action menus use right-to-left alignment.
   */
  @property({ type: Boolean, attribute: false }) isRTL = false;

  /**
   * `isRTL`, or the document direction when `isRTL` is not set.
   * @internal
   */
  private rtl = false;

  /**
   * Selector strings for finding focusable elements.
   *
   * Design rationale:
   * - BUTTON_SELECTORS: Used for fixed-actions slot. Targets Carbon buttons and native buttons.
   * - NAV_BUTTON_SELECTORS: Used for navigation slot. Includes overflow menu for navigation patterns.
   * - TOOLBAR_ACTION_SELECTOR: Specifically targets toolbar icon buttons (most common action type).
   * - FOCUSABLE_SELECTORS: Fallback selector for any focusable element. Uses "*" because the
   *   tryFocus() utility already validates each candidate:
   *   - Visibility checks on the element itself (display, visibility, hidden, inert, aria-hidden)
   *   - Focusability validation (handles standard elements and custom elements with delegatesFocus)
   *   - Actual focus verification (checks that the deep active element sits inside it)
   *   tryFocus() doesn't check ancestors, so the fallback walk skips hidden, inert, and
   *   aria-hidden subtrees itself (HIDDEN_SUBTREE_SELECTOR).
   */
  private static readonly BUTTON_SELECTORS =
    'cds-button, cds-icon-button, button';

  private static readonly NAV_BUTTON_SELECTORS =
    'cds-button, cds-icon-button, cds-overflow-menu, button';

  private static readonly FOCUSABLE_SELECTORS = '*';

  private static readonly HIDDEN_SUBTREE_SELECTOR =
    '[aria-hidden="true"], [inert], [hidden]';

  private static readonly TOOLBAR_ACTION_SELECTOR =
    'cds-icon-button:not([disabled])';

  /**
   * Attempts to focus an element if it's focusable and not disabled.
   * Uses the enhanced tryFocus utility from focus-utils which checks
   * visibility, accessibility attributes, and proper focusability.
   *
   * @param element - The element to attempt to focus
   * @returns True if focus was successfully set, false otherwise
   */
  private tryFocusElement(element: Element | null | undefined): boolean {
    return tryFocus(element);
  }

  /**
   * Attempts to focus buttons within a named slot.
   * Reduces duplication by centralizing slot querying logic.
   *
   * @param slotName - The name of the slot to query
   * @param selectors - CSS selector string for buttons to find
   * @returns True if a button was focused, false otherwise
   */
  private tryFocusSlotButtons(slotName: string, selectors: string): boolean {
    const slot = this.shadowRoot?.querySelector(
      `slot[name="${slotName}"]`
    ) as HTMLSlotElement | null;

    if (!slot) {
      return false;
    }

    for (const el of slot.assignedElements()) {
      // The assigned element might be the button itself, or a wrapper around it
      const button = el.matches(selectors) ? el : el.querySelector(selectors);
      if (button instanceof HTMLElement && this.tryFocusElement(button)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Requests focus on the best available focusable element within the component.
   * This method implements a generic focus management pattern that can be used
   * across all web components.
   *
   * Priority order:
   * 1. First enabled button in the navigation slot
   * 2. First enabled button in fixed-actions slot (usually close button)
   * 3. First enabled action button from toolbar (rendered by actions array)
   * 4. Any other focusable element (last resort)
   *
   * @returns True if focus was successfully set, false otherwise
   */
  requestFocus(): boolean {
    // Define focus strategies in priority order
    const focusStrategies = [
      // 1. Try the navigation slot
      () =>
        this.tryFocusSlotButtons(
          'navigation',
          CdsAiChatChatHeader.NAV_BUTTON_SELECTORS
        ),
      // 2. Try fixed-actions slot
      () =>
        this.tryFocusSlotButtons(
          'fixed-actions',
          CdsAiChatChatHeader.BUTTON_SELECTORS
        ),
      // 3. Try toolbar action buttons
      () => {
        const toolbar = this.shadowRoot?.querySelector(
          `${prefix}-aichat-toolbar`
        );
        const buttons = toolbar?.shadowRoot?.querySelectorAll(
          CdsAiChatChatHeader.TOOLBAR_ACTION_SELECTOR
        );
        return (
          buttons?.[0] instanceof HTMLElement &&
          this.tryFocusElement(buttons[0])
        );
      },
      // 4. Try any focusable element as last resort, in composed tree order so
      // slotted content and nested shadow roots are searched too
      () => {
        if (!this.shadowRoot) {
          return false;
        }
        const isHiddenSubtree = (node: Node) =>
          node instanceof Element &&
          node.matches(CdsAiChatChatHeader.HIDDEN_SUBTREE_SELECTOR);
        for (const node of walkComposedTree(
          this.shadowRoot,
          0,
          undefined,
          isHiddenSubtree
        )) {
          if (
            node instanceof HTMLElement &&
            node.matches(CdsAiChatChatHeader.FOCUSABLE_SELECTORS) &&
            this.tryFocusElement(node)
          ) {
            return true;
          }
        }
        return false;
      },
    ];

    // Execute strategies until one succeeds
    return focusStrategies.some((strategy) => strategy());
  }

  /**
   * Array of actions that can overflow into a menu when space is limited.
   */
  @property({ type: Array, attribute: false })
  actions: Action[] = [];

  /**
   * Enable overflow behavior for actions.
   */
  @property({ type: Boolean, attribute: 'overflow', reflect: true })
  overflow = false;

  willUpdate() {
    this.rtl = this.isRTL || isDirectionRTL();
  }

  render() {
    return html`
      <cds-aichat-toolbar
        .actions=${this.actions}
        .isRTL=${this.rtl}
        ?overflow=${this.overflow}>
        <slot name="navigation" slot="navigation"></slot>
        <slot name="title" slot="title"></slot>
        <slot name="fixed-actions" slot="fixed-actions"></slot>
        <slot name="decorator" slot="decorator"></slot>
      </cds-aichat-toolbar>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-chat-header': CdsAiChatChatHeader;
  }
}

export { CdsAiChatChatHeader };
export default CdsAiChatChatHeader;
