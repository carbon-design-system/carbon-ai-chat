/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import '@carbon/web-components/es/components/button/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import '@carbon/web-components/es/components/overflow-menu/index.js';
import '@carbon/web-components/es/components/menu/index.js';
import type { Action } from '../aichat-toolbar/aichat-toolbar.js';
import type { BaseOverflowMenuItem } from '../../typings/overflow-menu.js';
import {
  activateOverflowMenuItem,
  suppressMenuItemSpaceScroll,
  stopMenuClickPropagation,
} from '../../globals/utils/menu-item-activation.js';
import { prefix } from '../../globals/settings.js';
import { PageObjectId } from '../../testing/PageObjectId.js';
import { tryFocus, walkComposedTree } from '../../globals/utils/focus-utils.js';
import { isDirectionRTL } from '../../globals/utils/rtl-utils.js';
import styles from './aichat-chat-header.scss?lit';

/**
 * Navigation overflow menu item configuration.
 * Uses BaseOverflowMenuItem which extends properties from CDSOverflowMenuItem.
 * This type is specifically for navigation menu items (no icon property).
 */
export type NavigationOverflowItem = BaseOverflowMenuItem;

/**
 * Chat Header component that wraps the Toolbar component.
 * Provides a consistent header for chat interfaces with support for
 * navigation, title, actions, and decorators (like AI labels).
 *
 * @element cds-aichat-chat-header
 * @slot navigation - Navigation controls (e.g., back button, overflow menu). Ignored when `navigation-type` is `back` or `overflow`.
 * @slot title - Title and name content. Ignored when `header-title` or `header-name` is set.
 * @slot decorator - Decorative elements like AI labels
 * @slot fixed-actions - Actions that never overflow (allows passing custom components)
 */
class CdsAiChatChatHeader extends LitElement {
  static get is() {
    return `${prefix}-aichat-chat-header`;
  }

  static styles = styles;

  /**
   * Whether action and navigation menus use right-to-left alignment.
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
   * Configuration constants for navigation elements.
   */
  private static readonly BACK_ICON_CONFIG = { slot: 'icon' };

  private static readonly NAV_TOOLTIP_CONFIG = {
    alignment: 'end',
    position: 'right',
    enterDelayMs: '0',
    leaveDelayMs: '0',
  };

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
   * 1. First enabled button in navigation (either slotted or rendered from properties)
   * 2. First enabled button in fixed-actions slot (usually close button)
   * 3. First enabled action button from toolbar (rendered by actions array)
   * 4. Any other focusable element (last resort)
   *
   * @returns True if focus was successfully set, false otherwise
   */
  requestFocus(): boolean {
    // Check if navigation is rendered from properties
    const hasNavigationProps =
      this.navigationType && this.navigationType !== 'none';

    // Define focus strategies in priority order
    const focusStrategies = [
      // 1. Try navigation - either slotted or rendered from properties
      () => {
        if (hasNavigationProps) {
          // Navigation rendered from properties - query toolbar's navigation slot
          const toolbar = this.shadowRoot?.querySelector(
            `${prefix}-aichat-toolbar`
          );
          const navSlot = toolbar?.shadowRoot?.querySelector(
            'slot[name="navigation"]'
          ) as HTMLSlotElement | null;

          if (navSlot) {
            // Get the assigned elements from the toolbar's navigation slot
            const assignedElements = navSlot.assignedElements();
            for (const el of assignedElements) {
              // The element itself might be the button (e.g., cds-icon-button)
              if (this.tryFocusElement(el)) {
                return true;
              }
              // Or it might be a wrapper div containing the button
              const button = el.querySelector(
                CdsAiChatChatHeader.NAV_BUTTON_SELECTORS
              );
              if (button && this.tryFocusElement(button)) {
                return true;
              }
            }
          }
          return false;
        } else {
          // Navigation slotted - query slot for buttons
          return this.tryFocusSlotButtons(
            'navigation',
            CdsAiChatChatHeader.NAV_BUTTON_SELECTORS
          );
        }
      },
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

  /**
   * Optional header title text to display.
   *
   * @deprecated Removed in 2.0.0. Put the title and name in the `title` slot instead.
   */
  @property({ type: String, attribute: 'header-title' })
  headerTitle = '';

  /**
   * Optional name text to display after the title.
   *
   * @deprecated Removed in 2.0.0. Put the title and name in the `title` slot instead.
   */
  @property({ type: String, attribute: 'header-name' })
  headerName = '';

  /**
   * Type of navigation to display: 'back', 'overflow', or 'none'.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: String, attribute: 'navigation-type' })
  navigationType: 'back' | 'overflow' | 'none' = 'none';

  /**
   * Icon for the back button (CarbonIcon object with render method).
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: Object, attribute: false })
  navigationBackIcon?: any;

  /**
   * Label/tooltip text for the back button.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: String, attribute: 'navigation-back-label' })
  navigationBackLabel = '';

  /**
   * Click handler for the back button.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: Object, attribute: false })
  navigationBackOnClick?: () => void;

  /**
   * Array of overflow menu items with text and onClick handlers or href.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: Array, attribute: false })
  navigationOverflowItems?: NavigationOverflowItem[];

  /**
   * Label/tooltip text for the overflow menu button.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: String, attribute: 'navigation-overflow-label' })
  navigationOverflowLabel = '';

  /**
   * Icon for the overflow menu button (CarbonIcon object with render method).
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: Object, attribute: false })
  navigationOverflowIcon?: any;

  /**
   * Click handler for when the overflow menu button is clicked (menu opened).
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  @property({ type: Object, attribute: false })
  navigationOverflowOnClick?: () => void;

  /**
   * Renders the overflow menu items.
   */
  private renderOverflowMenuItems() {
    return this.navigationOverflowItems?.map(
      (item) => html`
        ${
          item.divider
            ? html`<cds-menu-item-divider></cds-menu-item-divider>`
            : nothing
        }
        <cds-menu-item
          label=${item.text}
          kind=${item.danger ? 'danger' : 'default'}
          danger-description=${item.dangerDescription || nothing}
          ?disabled=${item.disabled}
          data-testid=${item.testId || nothing}
          @keydown=${suppressMenuItemSpaceScroll}
          @click=${() => activateOverflowMenuItem(item)}>
        </cds-menu-item>
      `
    );
  }

  /**
   * Checks if back navigation should be rendered.
   * @returns True if back navigation type is set and icon is provided
   */
  private shouldRenderBackNavigation(): boolean {
    return this.navigationType === 'back' && !!this.navigationBackIcon;
  }

  /**
   * Checks if overflow navigation should be rendered.
   * @returns True if overflow navigation type is set and items are available
   */
  private shouldRenderOverflowNavigation(): boolean {
    return (
      this.navigationType === 'overflow' &&
      !!this.navigationOverflowItems?.length
    );
  }

  /**
   * Gets the configuration object for overflow menu icon.
   * @returns Icon loader configuration with class and slot
   */
  private getOverflowIconConfig() {
    return {
      class: `${prefix}-aichat-chat-header-overflow-icon`,
      slot: 'icon',
    };
  }

  /**
   * Renders the back navigation button.
   * @returns Template result for back button
   */
  private renderBackNavigation() {
    return html`
      <div slot="navigation">
        <cds-icon-button
          kind="ghost"
          size="md"
          tooltip-alignment=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.alignment}
          tooltip-position=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.position}
          enter-delay-ms=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.enterDelayMs}
          leave-delay-ms=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.leaveDelayMs}
          @click=${this.navigationBackOnClick}>
          ${iconLoader(
            this.navigationBackIcon,
            CdsAiChatChatHeader.BACK_ICON_CONFIG
          )}
          <span slot="tooltip-content">${this.navigationBackLabel}</span>
        </cds-icon-button>
      </div>
    `;
  }

  /**
   * Renders the overflow navigation menu.
   * @returns Template result for overflow menu
   */
  private renderOverflowNavigation() {
    const triggerAlignment = this.rtl ? 'left' : 'right';

    return html`
      <div
        slot="navigation"
        class="${prefix}-aichat-chat-header-overflow-wrapper">
        <cds-overflow-menu
          autoalign
          align=${triggerAlignment}
          menu-alignment="bottom-start"
          tooltip-alignment=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.alignment}
          tooltip-position=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.position}
          enter-delay-ms=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.enterDelayMs}
          leave-delay-ms=${CdsAiChatChatHeader.NAV_TOOLTIP_CONFIG.leaveDelayMs}
          @click=${this.navigationOverflowOnClick}>
          ${
            this.navigationOverflowIcon
              ? iconLoader(
                  this.navigationOverflowIcon,
                  this.getOverflowIconConfig()
                )
              : nothing
          }
          <span slot="tooltip-content">${this.navigationOverflowLabel}</span>
          <cds-menu @click=${stopMenuClickPropagation}>
            ${this.renderOverflowMenuItems()}
          </cds-menu>
        </cds-overflow-menu>
      </div>
    `;
  }

  /**
   * Renders the navigation content based on navigationType.
   * Uses guard clauses and extracted methods for clarity.
   * @returns Template result for navigation or nothing
   */
  private renderNavigation() {
    if (!this.navigationType || this.navigationType === 'none') {
      return nothing;
    }

    if (this.shouldRenderBackNavigation()) {
      return this.renderBackNavigation();
    }

    if (this.shouldRenderOverflowNavigation()) {
      return this.renderOverflowNavigation();
    }

    return nothing;
  }

  /**
   * Renders the title content based on headerTitle and headerName properties.
   * @returns Template result for title content or title slot
   */
  private renderTitle() {
    const hasTitle = this.headerTitle || this.headerName;

    if (!hasTitle) {
      return html`<slot name="title" slot="title"></slot>`;
    }

    return html`
      <div slot="title" class="cds-aichat-chat-header__title">
        ${
          this.headerTitle
            ? html`
                <span
                  class="cds-aichat-chat-header__title-text"
                  data-testid=${PageObjectId.HEADER_TITLE}>
                  ${this.headerTitle}
                </span>
              `
            : nothing
        }
        ${
          this.headerName
            ? html`
                <span
                  class="cds-aichat-chat-header__name-text"
                  data-testid=${PageObjectId.HEADER_NAME}>
                  ${this.headerName}
                </span>
              `
            : nothing
        }
      </div>
    `;
  }

  willUpdate() {
    this.rtl = this.isRTL || isDirectionRTL();
  }

  render() {
    // Determine if we should render navigation from props or use slot
    const hasNavigationProps =
      this.navigationType && this.navigationType !== 'none';
    const navigationContent = hasNavigationProps
      ? this.renderNavigation()
      : html`<slot name="navigation" slot="navigation"></slot>`;

    return html`
      <cds-aichat-toolbar
        .actions=${this.actions}
        .isRTL=${this.rtl}
        ?overflow=${this.overflow}
        titleText=${this.headerTitle || nothing}
        nameText=${this.headerName || nothing}
        data-testid=${PageObjectId.CHAT_HEADER}>
        ${navigationContent}
        ${!this.headerTitle && !this.headerName ? this.renderTitle() : nothing}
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
