/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import AiLaunch24 from '@carbon/icons/es/ai-launch/24.js';
import ChatLaunch24 from '@carbon/icons/es/chat--launch/24.js';
import { prefix } from '../../globals/settings.js';
import commonStyles from '../../globals/scss/common.scss?lit';
import { stylesForHost } from '../../globals/utils/host-styles.js';
import styles from './aichat-launcher.scss?lit';
import {
  BUTTON_KIND,
  BUTTON_TOOLTIP_POSITION,
  BUTTON_TYPE,
} from '@carbon/web-components/es/components/button/defs.js';

/**
 * Launcher button — opens the AI Chat window.
 *
 * @element cds-aichat-launcher
 * @fires {CustomEvent<null>} cds-aichat-launcher-toggle - The launcher requests a visibility change.
 */
class CDSAIChatLauncher extends LitElement {
  static get is() {
    return `${prefix}-aichat-launcher`;
  }

  static styles = [commonStyles, stylesForHost(styles, this.is)];

  /**
   * Shows the unread indicator dot when `true` and `unreadMessageCount` is 0.
   */
  @property({ type: Boolean, attribute: 'show-unread-indicator' })
  showUnreadIndicator = false;

  /**
   * Number of unread messages. Displays a count badge when greater than 0.
   */
  @property({ type: Number, attribute: 'unread-message-count' })
  unreadMessageCount = 0;

  /**
   * Aria label shown when the chat window is closed (launcher is in its
   * "open chat" state).
   */
  @property({ attribute: 'closed-label' })
  closedLabel = '';

  /**
   * Aria label shown when the chat window is open (launcher is in its
   * "close chat" state).
   */
  @property({ attribute: 'open-label' })
  openLabel = '';

  /**
   * When `true`, renders the AI launch icon. When `false`, renders the
   * standard chat launch icon.
   */
  @property({ type: Boolean, attribute: 'ai-enabled' })
  aiEnabled = false;

  /**
   * Optional URL for a custom avatar image. When provided, the avatar
   * replaces the default icon.
   */
  @property({ attribute: 'launcher-avatar-url' })
  launcherAvatarUrl?: string;

  /**
   * Pre-formatted screen-reader label suffix for the unread message count
   * (e.g. "3 unread messages"). Appended to the button aria-label when set.
   */
  @property({ attribute: 'unread-label' })
  unreadLabel?: string;

  /**
   * Optional tooltip position to be rendered when hovering over the launcher, defaults to top
   */
  @property({ type: String, attribute: 'tooltip-position' })
  tooltipPosition?: BUTTON_TOOLTIP_POSITION = BUTTON_TOOLTIP_POSITION.TOP;

  /**
   * Value for computed aria-label set on the element.
   * @internal
   */
  private get _ariaLabel(): string {
    return [this.closedLabel, this.unreadLabel].filter(Boolean).join('. ');
  }

  private _renderIcon() {
    if (this.launcherAvatarUrl) {
      return html`<img
        class="cds-aichat--launcher__avatar"
        src=${this.launcherAvatarUrl}
        aria-hidden
        alt="" />`;
    } else if (this.aiEnabled) {
      return iconLoader(AiLaunch24);
    } else {
      return iconLoader(ChatLaunch24);
    }
  }

  private _renderBadge() {
    if (this.unreadMessageCount === 0 && !this.showUnreadIndicator) {
      return nothing;
    }

    return html`<div class="cds-aichat--count-indicator">
      ${this.unreadMessageCount > 0 ? this.unreadMessageCount : ''}
    </div>`;
  }

  private _handleToggle() {
    this.dispatchEvent(
      new CustomEvent<null>(`${prefix}-aichat-launcher-toggle`, {
        bubbles: true,
        composed: true,
      })
    );
  }

  /**
   * Moves focus to the launcher's button, such as when the chat closes. The
   * launcher must be visible.
   */
  focus(options?: FocusOptions) {
    // Not `delegatesFocus`: the host can be wider than the button, and a click
    // on the empty space would focus it. Carbon's own `focus()` drops `options`,
    // so target the native button.
    const button = this.shadowRoot
      ?.querySelector('cds-aichat-button')
      ?.shadowRoot?.querySelector('button');

    if (button) {
      button.focus(options);
      return;
    }

    super.focus(options);
  }

  render() {
    return html`<div class="cds-aichat-launcher">
      <cds-aichat-button
        aria-label=${this._ariaLabel}
        tooltip-text=${this._ariaLabel}
        tooltip-position=${this.tooltipPosition}
        kind=${BUTTON_KIND.PRIMARY}
        type=${BUTTON_TYPE.BUTTON}
        @click=${this._handleToggle}>
        <div class="cds-aichat--launcher__wrapper">
          <div class="cds-aichat--launcher__icon-holder">
            ${this._renderIcon()}
          </div>
        </div>
        ${this._renderBadge()}
      </cds-aichat-button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-launcher': CDSAIChatLauncher;
  }
}

export { CDSAIChatLauncher };
export default CDSAIChatLauncher;
