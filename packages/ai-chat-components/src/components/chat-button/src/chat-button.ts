/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { property } from 'lit/decorators.js';
import { PropertyValues } from 'lit';
import { CHAT_BUTTON_SIZE } from '../defs';
import {
  BUTTON_KIND as CHAT_BUTTON_KIND,
  BUTTON_TYPE as CHAT_BUTTON_TYPE,
  BUTTON_TOOLTIP_ALIGNMENT as CHAT_BUTTON_TOOLTIP_ALIGNMENT,
  BUTTON_TOOLTIP_POSITION as CHAT_BUTTON_TOOLTIP_POSITION,
} from '@carbon/web-components/es/components/button/button.js';
import CDSButton from '@carbon/web-components/es/components/button/button.js';
import { carbonElement } from '../../../globals/decorators/index.js';
import prefix from '../../../globals/settings.js';
import commonStyles from '../../../globals/scss/common.scss?lit';
import styles from './chat-button.scss?lit';

export {
  CHAT_BUTTON_KIND,
  CHAT_BUTTON_TYPE,
  CHAT_BUTTON_SIZE,
  CHAT_BUTTON_TOOLTIP_ALIGNMENT,
  CHAT_BUTTON_TOOLTIP_POSITION,
};

export type ChatButtonSize =
  CHAT_BUTTON_SIZE.SMALL | CHAT_BUTTON_SIZE.MEDIUM | CHAT_BUTTON_SIZE.LARGE;

/**
 * Component extending the @carbon/web-components' button
 *
 * @element cds-aichat-button
 */
@carbonElement(`${prefix}-button`)
class CDSAIChatButton extends CDSButton {
  static styles = [commonStyles, styles];

  /**
   * Specify whether the `ChatButton` should be rendered as a quick action button
   */
  @property({ type: Boolean, attribute: 'is-quick-action' })
  isQuickAction = false;

  /**
   * Makes a quick action unavailable but keeps it in the Tab order, so a
   * keyboard or screen reader user can still reach it. `disabled` wins when
   * both are set.
   *
   * @internal
   */
  @property({ type: Boolean, attribute: false })
  softDisabled = false;

  // Blocks every click on a selected or soft-disabled button, including
  // programmatic el.click() and activation from a screen reader. Registered
  // manually (not via @HostListener) to avoid mutating the shared
  // CDSButton._hostListeners table.
  private readonly _handleSelectedClick = (e: Event): void => {
    if (this.isSelected || (this.isQuickAction && this.softDisabled)) {
      e.stopImmediatePropagation();
    }
  };

  connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('click', this._handleSelectedClick, {
      capture: true,
    });
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this._handleSelectedClick, {
      capture: true,
    });
    super.disconnectedCallback();
  }

  /**
   * Button size.
   * Options: "sm", "md", "lg".
   */
  @property({ reflect: true, attribute: 'size' })
  declare size: ChatButtonSize;

  /**
   * @internal
   */
  private readonly allowedSizes: CHAT_BUTTON_SIZE[] = [
    CHAT_BUTTON_SIZE.SMALL,
    CHAT_BUTTON_SIZE.MEDIUM,
    CHAT_BUTTON_SIZE.LARGE,
  ];

  protected willUpdate(changedProps: PropertyValues<this>): void {
    if (
      changedProps.has('isQuickAction') ||
      changedProps.has('isSelected') ||
      changedProps.has('softDisabled') ||
      changedProps.has('disabled') ||
      changedProps.has('href') ||
      changedProps.has('size') ||
      changedProps.has('kind')
    ) {
      this._normalizeButtonState(changedProps);
    }
  }

  updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    const button = this.shadowRoot?.querySelector('button');
    if (!button) {
      return;
    }
    // Carbon's template only sets aria-pressed on ghost icon-only buttons, so
    // the chosen quick action's state is set here, after each render.
    const isChosen = this.isQuickAction && this.isSelected;
    if (isChosen) {
      button.setAttribute('aria-pressed', 'true');
      // WebKit keeps reporting a button as not pressed when aria-pressed
      // arrives after it rendered. Setting a role makes it read the state.
      button.setAttribute('role', 'button');
    } else if (this._exposesChosenState) {
      button.removeAttribute('aria-pressed');
      button.removeAttribute('role');
    }
    this._exposesChosenState = isChosen;

    const isUnavailable = isChosen || (this.isQuickAction && this.softDisabled);
    if (isUnavailable) {
      button.setAttribute('aria-disabled', 'true');
    } else if (this._exposesUnavailable) {
      button.removeAttribute('aria-disabled');
    }
    this._exposesUnavailable = isUnavailable;
  }

  /**
   * @internal
   */
  private _exposesChosenState = false;

  /**
   * @internal
   */
  private _exposesUnavailable = false;

  private _normalizeButtonState(changedProps: PropertyValues<this>): void {
    if (this.isQuickAction) {
      this.size = CHAT_BUTTON_SIZE.SMALL;
      if (!changedProps.has('kind')) {
        this.kind = CHAT_BUTTON_KIND.GHOST;
      }

      // A selected button stays in the accessibility tree so screen readers
      // can still find the choice. It leaves `this.disabled` untouched so it
      // always reflects exactly what the consumer set; the click listener,
      // tabIndex, and aria-disabled make it unavailable instead. With
      // `softDisabled` it also stays in the Tab order.
      const isBlocked =
        this.disabled || (this.isSelected && !this.softDisabled);
      this.tabIndex = isBlocked ? -1 : 0;
      this.toggleAttribute('data-is-selected', this.isSelected);
      // The click listener can't stop a link from opening, so a selected link
      // is inert.
      this.inert = this.isSelected && Boolean(this.href);

      return;
    }

    if (!this.allowedSizes.includes(this.size as CHAT_BUTTON_SIZE)) {
      this.size = CHAT_BUTTON_SIZE.LARGE;
    }

    if (
      !Object.values(CHAT_BUTTON_KIND).includes(this.kind as CHAT_BUTTON_KIND)
    ) {
      this.kind = CHAT_BUTTON_KIND.PRIMARY;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-button': CDSAIChatButton;
  }
}

export { CDSAIChatButton };
export default CDSAIChatButton;
