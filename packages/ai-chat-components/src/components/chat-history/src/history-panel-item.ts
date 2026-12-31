/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html } from 'lit';
import { property, query } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { classMap } from 'lit/directives/class-map.js';
import prefix from '../../../globals/settings.js';

import { carbonElement } from '../../../globals/decorators/carbon-element.js';
import './history-panel-item-input.js';
import FocusMixin from '@carbon/web-components/es/globals/mixins/focus.js';
import HostListener from '@carbon/web-components/es/globals/decorators/host-listener.js';
import HostListenerMixin from '@carbon/web-components/es/globals/mixins/host-listener.js';
import { CarbonIcon } from '@carbon/web-components/es/globals/internal/icon-loader-utils.js';
import OverflowMenuVertical16 from '@carbon/icons/es/overflow-menu--vertical/16.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import '@carbon/web-components/es/components/overflow-menu/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import {
  adoptOnRoot,
  setVarsForSelector,
} from '../../shared/dynamic-css-var-sheet.js';

import styles from './chat-history.scss?lit';

export interface Action {
  text: string;
  delete?: boolean;
  divider?: boolean;
  /**
   * Prevents activation while keeping the action visible. Defaults to false.
   */
  disabled?: boolean;
  icon: CarbonIcon;
  onClick: () => void;
}

/**
 * Chat History panel item.
 *
 * @element cds-aichat-history-panel-item
 * @fires history-panel-item-input-change
 *   Bubbles up from the inner input component on every input value change when `rename` is true.
 * @fires history-panel-item-input-cancel
 *   Bubbles up from the inner input component when the rename is canceled.
 * @fires history-panel-item-input-save
 *   Bubbles up from the inner input component when the rename is saved.
 *
 */
@carbonElement(`${prefix}-history-panel-item`)
class CDSAIChatHistoryPanelItem extends HostListenerMixin(
  FocusMixin(LitElement)
) {
  /**
   * `true` if the history panel item is selected.
   */
  @property({ type: Boolean, reflect: true })
  selected = false;

  /**
   * id of chat history item element
   */
  @property({ type: String, reflect: true })
  id;

  /**
   * Chat history item name.
   */
  @property({ reflect: true })
  name!: string;

  /**
   * `true` if the history panel item is in rename mode.
   *  rename mode switches the history panel item into an input component.
   */
  @property({ type: Boolean, reflect: true })
  rename = false;
  /**
   * Actions for each panel item.
   */
  @property({ type: Array })
  actions: Action[] = [];

  /**
   * Overflow tooltip label
   */
  @property({ type: String, attribute: 'overflow-menu-label' })
  overflowMenuLabel = 'Options';

  /**
   * `true` to always show the actions menu for this item.
   * When set, the actions menu will be visible without requiring hover or selection.
   * Can be set directly on the item or inherited from the parent panel's `show-actions` attribute.
   */
  @property({ type: Boolean, reflect: true, attribute: 'show-actions' })
  showActions = false;

  /**
   * `true` if the rename input is in an invalid state.
   */
  @property({ type: Boolean, reflect: true, attribute: 'rename-invalid' })
  renameInvalid = false;

  /**
   * Error message to display below the rename input when it is invalid.
   */
  @property({
    type: String,
    reflect: true,
    attribute: 'rename-invalid-message',
  })
  renameInvalidMessage = '';

  /**
   * `true` if the parent menu is expanded.
   * This is automatically set based on the parent history-panel-menu's expanded attribute.
   */
  @property({ type: Boolean, reflect: true, attribute: 'parent-menu-expanded' })
  parentMenuExpanded = true;

  @query(`${prefix}-history-panel-item-input`) input!: HTMLElement;

  @query('cds-overflow-menu') overflowMenu!: HTMLElement;
  @query('cds-overflow-menu-body') overflowMenuBody!: HTMLElement;

  private _overflowMenuBodyElement?: HTMLElement;
  private _overflowMenuBodyFlippedClass = `${prefix}--history-overflow-menu-body--flipped`;
  private _overflowMenuBodyFlippedSelector = `cds-overflow-menu-body.${this._overflowMenuBodyFlippedClass}`;

  private _adoptOverflowMenuBodyStyles(overflowMenuBody: HTMLElement) {
    const root = overflowMenuBody.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) {
      adoptOnRoot(root);
    }
  }

  private _adoptOverflowMenuBodyStylesAfterPortal(
    overflowMenuBody: HTMLElement
  ) {
    requestAnimationFrame(() => {
      this._adoptOverflowMenuBodyStyles(overflowMenuBody);
    });
  }

  /**
   * `true` when a rename ends while focus is in the rename input.
   */
  private _focusRowAfterRename = false;

  /**
   * MutationObserver to watch for changes to parent panel's always-show-actions attribute
   */
  private _parentObserver?: MutationObserver;

  /**
   * Event listener for parent menu toggle events
   */
  private _parentMenuToggleListener?: EventListener;

  /**
   * Reference to parent menu element
   */
  private _parentMenu?: HTMLElement;

  /**
   *
   * The current cds-overflow-menu doesn't support opening the menu body in different
   * directions (top / bottom). This method detects if there's enough space below
   * the menu trigger to show the menu body, and if not, it flips the menu to open upward
   * by setting the `transform` style on the menu body; This is a workaround until the
   * Carbon core team adds support for this.
   *
   */
  private _adjustMenuPosition() {
    if (!this.overflowMenu || !this.overflowMenuBody) {
      return;
    }
    const overflowMenuBody = this.overflowMenuBody;
    this._overflowMenuBodyElement = overflowMenuBody;
    this._adoptOverflowMenuBodyStyles(overflowMenuBody);

    const menuRect = this.overflowMenu.getBoundingClientRect();
    const menuTriggerHeight = menuRect.height;
    setVarsForSelector(this._overflowMenuBodyFlippedSelector, {
      transform: `translateY(calc(-100% - ${menuTriggerHeight}px))`,
    });
    const menuBodyRect = overflowMenuBody.getBoundingClientRect();
    const actualMenuHeight = menuBodyRect.height || this.actions.length * 40; // fallback

    const parentContainer = this.closest(`${prefix}-history-content`);
    if (!parentContainer) {
      return;
    }

    const containerRect = parentContainer.getBoundingClientRect();
    const spaceBelow = containerRect.bottom - menuRect.bottom;
    const spaceAbove = menuRect.top - containerRect.top;

    const flipUp = spaceBelow < actualMenuHeight && spaceAbove > spaceBelow;
    overflowMenuBody.classList.toggle(
      this._overflowMenuBodyFlippedClass,
      flipUp
    );
    this._adoptOverflowMenuBodyStylesAfterPortal(overflowMenuBody);
  }

  /**
   * Handler for overflow menu trigger keydown event
   *
   * * @param event The event.
   */
  private _handleMenuTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      this._adjustMenuPosition();
    }
    const menu = event.currentTarget as HTMLElement & { open: boolean };
    if (event.key === 'Escape' && menu.open) {
      event.preventDefault();
      event.stopPropagation();
      menu.open = false;
    }
  };

  /**
   * Handle menu item clicks
   */
  private _handleMenuItemClick = (event: Event) => {
    const target = event.currentTarget as HTMLElement;
    if (target.hasAttribute('disabled')) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }
    const menuItemText =
      target.getAttribute('data-action-text') || target.textContent?.trim();

    // Dispatch a custom event with item details
    const itemActionEvent = new CustomEvent('history-item-menu-action', {
      bubbles: true,
      composed: true,
      detail: {
        action: menuItemText,
        itemId: this.id,
        itemName: this.name,
        element: this,
      },
    });
    this.dispatchEvent(itemActionEvent);
    return true;
  };

  /**
   * Restore focus before a render drops it to the body, from a disabled action
   * or from the rename input.
   */
  willUpdate(changedProperties: Map<string, any>) {
    super.willUpdate(changedProperties);
    this._noteRenameEnd(changedProperties);
    const menu = this.overflowMenu as (HTMLElement & { open: boolean }) | null;
    if (!changedProperties.has('actions') || !menu?.open) {
      return;
    }
    // Carbon portals the menu body out of this shadow root, so follow focus.
    let focused = this.ownerDocument.activeElement;
    while (
      focused?.shadowRoot?.activeElement &&
      !focused.matches('cds-overflow-menu-item')
    ) {
      focused = focused.shadowRoot.activeElement;
    }
    const body = focused?.closest('cds-overflow-menu-body') as
      (HTMLElement & { parent: HTMLElement }) | null;
    if (!focused?.matches('cds-overflow-menu-item') || body?.parent !== menu) {
      return;
    }
    const focusedIndex = Array.from(
      body.querySelectorAll('cds-overflow-menu-item')
    ).indexOf(focused);
    const focusedAction = changedProperties.get('actions')?.[focusedIndex];
    if (
      focusedAction &&
      this.actions.some(
        (action) => action.disabled && action.text === focusedAction.text
      )
    ) {
      menu.open = false;
      menu.focus();
    }
  }

  /**
   * Removing the rename input drops focus to the body, so the row takes it
   * back. A rename that ends because focus moved away leaves focus alone.
   */
  private _noteRenameEnd(changedProperties: Map<string, any>) {
    if (
      changedProperties.get('rename') === true &&
      !this.rename &&
      this.matches(':focus-within')
    ) {
      this._focusRowAfterRename = true;
    }
  }

  /**
   * Handler for menu item keydown event
   *
   * * @param event The event.
   */
  private _handleMenuItemKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      // Carbon closes the menu and then focuses the trigger, but the trigger
      // hides once the menu closes unless focus is already in this row. Focus
      // it now, while the open menu keeps it visible.
      this.overflowMenu?.focus();
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!this._handleMenuItemClick(event)) {
        return;
      }
      // Close the overflow menu after handling the action
      if (this.overflowMenu) {
        (this.overflowMenu as any).open = false;
      }
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      this._focusAdjacentMenuItem(event, event.key === 'ArrowDown' ? 1 : -1);
    }
  };

  /**
   * Moves focus to the next or previous enabled menu item, wrapping at the
   * ends.
   */
  private _focusAdjacentMenuItem(event: KeyboardEvent, direction: 1 | -1) {
    // Find the menu body - the event target is the menu item
    const target = event.target as HTMLElement;
    const menuBody = target.closest('cds-overflow-menu-body');

    if (!menuBody) {
      return;
    }

    const menuItems = Array.from(
      menuBody.querySelectorAll('cds-overflow-menu-item:not([disabled])')
    ) as HTMLElement[];

    if (menuItems.length === 0) {
      return;
    }

    const currentIndex = menuItems.findIndex(
      (item) =>
        item.contains(document.activeElement) ||
        item === document.activeElement ||
        item.matches(':focus-within')
    );

    let nextIndex: number;
    if (currentIndex === -1) {
      // No item focused, focus first or last
      nextIndex = direction === 1 ? 0 : menuItems.length - 1;
    } else {
      // Navigate to next/previous with wrapping
      nextIndex = currentIndex + direction;
      if (nextIndex < 0) {
        nextIndex = menuItems.length - 1;
      } else if (nextIndex >= menuItems.length) {
        nextIndex = 0;
      }
    }

    menuItems[nextIndex]?.focus();
  }

  @HostListener('click')
  // @ts-ignore: The decorator refers to this method but TS thinks this method is not referred to
  private _handleClick(event: Event) {
    const composedPath = event.composedPath();

    // Enter and clicks in the rename field and on its buttons don't choose the
    // chat. Saving or cancelling has already ended the rename by now, so check
    // the path too. A drag that starts in the field can end on the row itself.
    const isRenameEvent =
      this.rename ||
      composedPath.some(
        (element) =>
          element instanceof HTMLElement &&
          element.localName === `${prefix}-history-panel-item-input`
      );
    if (isRenameEvent) {
      return;
    }

    // Check if the click originated from an interactive element (overflow menu, etc.)
    // by checking the composed path for any overflow menu elements
    const isOverflowMenuClick = composedPath.some((element) => {
      if (element instanceof HTMLElement) {
        const tagName = element.tagName?.toLowerCase();
        return (
          tagName?.includes('overflow-menu') ||
          tagName === 'cds-overflow-menu' ||
          tagName === 'cds-overflow-menu-body' ||
          tagName === 'cds-overflow-menu-item'
        );
      }
      return false;
    });

    if (isOverflowMenuClick) {
      return;
    }

    // Dispatch a custom event with item details
    const itemActionEvent = new CustomEvent('history-item-selected', {
      bubbles: true,
      composed: true,
      detail: {
        itemId: this.id,
        itemName: this.name,
        element: this,
      },
    });
    this.dispatchEvent(itemActionEvent);
  }

  @HostListener('keydown')
  // @ts-ignore: The decorator refers to this method but TS thinks this method is not referred to
  private _handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      // Enter held down to save a rename repeats on the row, which has focus by
      // then.
      if (!event.repeat) {
        this._handleClick(event);
      }
    }
  };

  connectedCallback() {
    super.connectedCallback();

    // The parent menu slots this host straight into a <ul>.
    if (!this.hasAttribute('role')) {
      this.setAttribute('role', 'listitem');
    }

    // Inherit show-actions from parent panel if not explicitly set on this item
    const parentPanel = this.closest(`${prefix}-history-panel`);
    if (parentPanel && !this.hasAttribute('show-actions')) {
      // Set initial value
      this.showActions = parentPanel.hasAttribute('show-actions');

      // Watch for changes to parent's show-actions attribute
      this._parentObserver = new MutationObserver(() => {
        const parentHasAttribute = parentPanel.hasAttribute('show-actions');
        this.showActions = parentHasAttribute;
      });

      this._parentObserver.observe(parentPanel, {
        attributes: true,
        attributeFilter: ['show-actions'],
      });
    }

    // Track parent menu's expanded state
    const parentMenu = this.closest(`${prefix}-history-panel-menu`);
    if (parentMenu) {
      this._parentMenu = parentMenu as HTMLElement;

      // Listen for toggle events from the parent menu
      this._parentMenuToggleListener = ((event: CustomEvent) => {
        this.parentMenuExpanded = event.detail.expanded;
      }) as EventListener;

      parentMenu.addEventListener(
        'cds-side-nav-menu-toggled',
        this._parentMenuToggleListener
      );
    }
  }

  disconnectedCallback() {
    this._overflowMenuBodyElement?.classList.remove(
      this._overflowMenuBodyFlippedClass
    );

    super.disconnectedCallback();
    this._parentObserver?.disconnect();

    // Remove event listener from parent menu
    if (this._parentMenu && this._parentMenuToggleListener) {
      this._parentMenu.removeEventListener(
        'cds-side-nav-menu-toggled',
        this._parentMenuToggleListener
      );
    }
  }

  firstUpdated() {
    if (this._parentMenu) {
      const expandedValue = (this._parentMenu as any).expanded;
      if (expandedValue !== undefined) {
        this.parentMenuExpanded = expandedValue;
      }
    }
  }

  updated(changedProperties: Map<string, any>) {
    super.updated(changedProperties);

    if (this._focusRowAfterRename) {
      this._focusRowAfterRename = false;
      this.shadowRoot
        ?.querySelector<HTMLElement>('button.cds--side-nav__link')
        ?.focus();
    }

    if (this.input) {
      this.input.addEventListener('history-panel-item-input-cancel', () => {
        this.rename = false;
        this.renameInvalid = false;
        this.renameInvalidMessage = '';
      });

      this.input.addEventListener('history-panel-item-input-save', (event) => {
        const newName = (event as CustomEvent).detail.newName;
        this.name = newName;
        this.rename = false;
        this.renameInvalid = false;
        this.renameInvalidMessage = '';
      });
    }
  }

  render() {
    const {
      id,
      selected,
      name,
      actions,
      rename,
      overflowMenuLabel,
      _adjustMenuPosition: adjustMenuPosition,
      _handleMenuTriggerKeyDown: handleMenuTriggerKeyDown,
      _handleMenuItemClick: handleMenuItemClick,
      _handleMenuItemKeyDown: handleMenuItemKeyDown,
    } = this;
    const classes = classMap({
      [`cds--side-nav__link`]: true,
      [`cds--side-nav__link--current`]: selected,
    });
    return html`
      ${
        !rename
          ? html` <button class="${classes}">
                <span part="name" class="cds--side-nav__link-text">
                  ${name}
                </span>
              </button>
              <div class="${prefix}--history-panel-item__actions">
                <slot name="actions">
                  <cds-overflow-menu
                    align="top-right"
                    size="sm"
                    .index=${Math.max(
                      1,
                      actions.findIndex((action) => !action.disabled) + 1
                    )}
                    @click=${adjustMenuPosition}
                    @keydown=${handleMenuTriggerKeyDown}>
                    ${iconLoader(OverflowMenuVertical16, {
                      class: `${prefix}--overflow-menu__icon`,
                      slot: 'icon',
                    })}
                    <span slot="tooltip-content">${overflowMenuLabel}</span>
                    <cds-overflow-menu-body flipped>
                      ${repeat(
                        actions,
                        (action) => action.text,
                        (action) =>
                          html`<cds-overflow-menu-item
                            ?danger=${action.delete}
                            ?divider=${action.divider}
                            ?disabled=${action.disabled}
                            @click=${handleMenuItemClick}
                            @keydown=${handleMenuItemKeyDown}
                            >${action.text}${action.icon}</cds-overflow-menu-item
                          >`
                      )}
                    </cds-overflow-menu-body>
                  </cds-overflow-menu>
                </slot>
              </div>`
          : html`
              <cds-aichat-history-panel-item-input
                value="${name}"
                item-id="${id}"
                ?invalid=${this.renameInvalid}
                invalid-message="${this.renameInvalidMessage}"></cds-aichat-history-panel-item-input>
            `
      }
    `;
  }

  static styles = styles;
}

export { CDSAIChatHistoryPanelItem };
export default CDSAIChatHistoryPanelItem;
