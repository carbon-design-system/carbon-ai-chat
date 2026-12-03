/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, PropertyValues, html } from 'lit';
import { property } from 'lit/decorators.js';
import { prefix } from '../../globals/settings.js';
import commonStyles from '../../globals/scss/common.scss?lit';
import { stylesForHost } from '../../globals/utils/host-styles.js';
import styles from './aichat-message-item-shell.scss?lit';

const blockClass = `${prefix}-aichat-message-item-shell`;

/**
 * Whether a row is sent by the user or received from the assistant.
 */
export type MessageItemShellRowType = 'request' | 'response';

/**
 * The frame for one message row. It provides slots for the byline, content,
 * attachments, and footer. It knows nothing about message data or response
 * types. Request and response rows use the same shell; the `row-type`
 * attribute controls the layout.
 *
 * @experimental
 * @element cds-aichat-message-item-shell
 *
 * @slot byline - The byline area. Slot a `cds-aichat-message-byline` here.
 * @slot - default slot. The message content.
 * @slot attachment - File upload chips or other attachments. The shell adds no announcements; the slotted content decides what screen readers hear.
 * @slot footer - Footer content from the host.
 */
class CDSAIChatMessageItemShell extends LitElement {
  static get is() {
    return blockClass;
  }

  static styles = [commonStyles, stylesForHost(styles, this.is)];

  /**
   * Whether the row is a request (outbound) or a response (inbound).
   * Controls the layout direction.
   */
  @property({ attribute: 'row-type', reflect: true })
  rowType?: MessageItemShellRowType;

  /**
   * Breaks the content out of the inset column.
   */
  @property({ type: Boolean, attribute: 'full-width', reflect: true })
  fullWidth = false;

  /**
   * Hides the avatar within the byline slot. The label and timestamp remain
   * visible. Applies to both row types.
   *
   * The shell sets `hidden` on the `slot="avatar"` child of the slotted
   * `cds-aichat-message-byline`, and the byline then renders no avatar box.
   * An avatar nested deeper is not hidden.
   */
  @property({ type: Boolean, attribute: 'hide-avatar', reflect: true })
  hideAvatar = false;

  /**
   * Watches the slotted byline for an avatar added, removed, or re-slotted
   * after the byline itself was slotted. `slotchange` does not report those.
   */
  private _bylineObserver = new MutationObserver(() => this._syncAvatar());

  connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._observeByline();
    }
  }

  disconnectedCallback() {
    this._bylineObserver.disconnect();
    super.disconnectedCallback();
  }

  protected firstUpdated() {
    this._observeByline();
    this._syncAvatar();
  }

  protected updated(changed: PropertyValues<this>) {
    if (changed.has('hideAvatar')) {
      this._syncAvatar();
    }
  }

  private _getByline(): Element | undefined {
    const slot = this.renderRoot.querySelector<HTMLSlotElement>(
      'slot[name="byline"]'
    );
    return slot
      ?.assignedElements({ flatten: true })
      .find((el) => el.localName === `${prefix}-aichat-message-byline`);
  }

  /**
   * Sets `hidden` on the byline's avatar to match `hideAvatar`.
   */
  private _syncAvatar = (): void => {
    const avatar = this._getByline()?.querySelector<HTMLElement>(
      ':scope > [slot="avatar"]'
    );
    if (avatar) {
      avatar.hidden = this.hideAvatar;
    }
  };

  /**
   * Re-targets the observer at the current byline, then syncs the avatar.
   */
  private _handleBylineSlotChange = (): void => {
    this._observeByline();
    this._syncAvatar();
  };

  private _observeByline(): void {
    this._bylineObserver.disconnect();
    const byline = this._getByline();
    if (byline) {
      this._bylineObserver.observe(byline, {
        childList: true,
        attributes: true,
        attributeFilter: ['slot'],
        subtree: true,
      });
    }
  }

  render() {
    return html`
      <div class="${blockClass}__byline">
        <slot name="byline" @slotchange=${this._handleBylineSlotChange}></slot>
      </div>
      <div class="${blockClass}__body">
        <div class="${blockClass}__content">
          <slot></slot>
        </div>
        <div class="${blockClass}__attachment">
          <slot name="attachment"></slot>
        </div>
        <div class="${blockClass}__footer">
          <slot name="footer"></slot>
        </div>
      </div>
    `;
  }
}

export { CDSAIChatMessageItemShell };
export default CDSAIChatMessageItemShell;

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-message-item-shell': CDSAIChatMessageItemShell;
  }
}
