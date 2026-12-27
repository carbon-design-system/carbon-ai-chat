/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, PropertyValues, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { carbonElement } from '../../../globals/decorators/index.js';
import prefix from '../../../globals/settings.js';
import commonStyles from '../../../globals/scss/common.scss?lit';
import { nodeToText } from '../../shared/node-to-text.js';
import styles from './message-item-shell.scss?lit';

const blockClass = `${prefix}-message-item-shell`;

/**
 * Whether a row is sent by the user or received from the assistant.
 */
export type MessageItemShellRowType = 'request' | 'response';

/**
 * Where a row asks the list to move focus.
 */
export type MessageItemShellMoveFocusDirection = 'previous' | 'next' | 'exit';

/**
 * Details sent with the move-focus event.
 */
export interface MessageItemShellMoveFocusDetail {
  /** `previous` and `next` are row neighbors. `exit` asks the host to leave the list. */
  direction: MessageItemShellMoveFocusDirection;
}

/**
 * Details sent with the announce event.
 */
export interface MessageItemShellAnnounceDetail {
  /** The text for a screen reader to read. */
  message: string;
}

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
 *
 * @fires {CustomEvent<MessageItemShellMoveFocusDetail>} cds-aichat-message-item-shell-move-focus -
 *   Fired when the focus handle gets an ArrowUp, ArrowDown, or Escape key. The row never moves
 *   focus to another row; the list resolves the target.
 * @fires {CustomEvent<MessageItemShellAnnounceDetail>} cds-aichat-message-item-shell-announce -
 *   Fired when the focus handle is activated with Enter, Space, or a click. The detail carries
 *   the handle's label for the host to announce.
 *
 * The `byline`, `attachment`, and `footer` areas take no space while their
 * slot is empty. A slot is empty when it holds no element and no non-blank
 * text, including a forwarded `<slot>` with nothing assigned.
 *
 * ### CSS custom properties
 *
 * - `--cds-aichat-message-item-shell-inset-start` sets the start padding of
 *   the row body. A response ignores it when `hide-avatar` is set.
 * - `--cds-aichat-message-item-shell-gap-block-start` sets the space between a
 *   response's byline and its content. It only applies with a byline present.
 * - `--cds-aichat-message-item-shell-byline-gap-before` sets the space above
 *   the byline, which separates the row from the one before it. It only
 *   applies with a byline present. Set it to `0` to remove the gap.
 */
@carbonElement(blockClass)
class CDSAIChatMessageItemShell extends LitElement {
  static styles = [commonStyles, styles];

  /** Name of the event fired when the focus handle asks the list to move focus. */
  static get eventMoveFocus() {
    return `${blockClass}-move-focus`;
  }

  /** Name of the event fired when the focus handle asks the host to announce its label. */
  static get eventAnnounce() {
    return `${blockClass}-announce`;
  }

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
   * Who said the message, such as "Assistant said", in the user's language.
   * It leads the label a screen reader reads when the row takes focus, and
   * the row's content follows it.
   *
   * Without it, the focus handle has no role until `focusHandle()` names it
   * by the row's content, so assistive tech isn't shown a button with no
   * name.
   */
  @property({ attribute: 'focus-handle-label' })
  focusHandleLabel = '';

  /**
   * Whether each slot holds content. A wrapper with an empty slot is hidden.
   */
  @state()
  private _hasByline = false;

  @state()
  private _hasAttachment = false;

  @state()
  private _hasFooter = false;

  /**
   * Watches the slotted byline for an avatar added, removed, or re-slotted
   * after the byline itself was slotted. `slotchange` does not report those.
   */
  private _bylineObserver = new MutationObserver(() => this._syncAvatar());

  connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._observeByline();
    } else {
      // Render the slots in the task the shell connects. Content placed in a
      // row in that task, such as a host's input-node element, is then
      // already slotted when it connects. Lit would render a microtask later.
      this.performUpdate();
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
      .find((el) => el.localName === `${prefix}-message-byline`);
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
   * Whether the slot holds an element or non-blank text once forwarded slots
   * are flattened.
   */
  private _slotHasContent(event: Event): boolean {
    return (event.target as HTMLSlotElement)
      .assignedNodes({ flatten: true })
      .some(
        (node) =>
          node.nodeType === Node.ELEMENT_NODE ||
          (node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim())
      );
  }

  /**
   * Re-targets the observer at the current byline, then syncs the avatar.
   */
  private _handleBylineSlotChange = (event: Event): void => {
    this._hasByline = this._slotHasContent(event);
    this._observeByline();
    this._syncAvatar();
  };

  private _handleAttachmentSlotChange = (event: Event): void => {
    this._hasAttachment = this._slotHasContent(event);
  };

  private _handleFooterSlotChange = (event: Event): void => {
    this._hasFooter = this._slotHasContent(event);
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

  /**
   * Moves focus to this row's focus handle and sets the handle's label to
   * `focusHandleLabel` followed by the row's content text.
   *
   * Focus goes to a handle inside the row instead of the row itself. A
   * focusable row would make a screen reader read all of it each time any
   * item inside it took focus.
   *
   * @returns Whether the handle now has focus. It is `false` when the row is
   *   hidden or not yet rendered.
   */
  focusHandle(): boolean {
    const handle = this._getHandle();
    if (!handle) {
      return false;
    }
    const strings: string[] = this.focusHandleLabel
      ? [this.focusHandleLabel]
      : [];
    this._getDefaultSlot()
      ?.assignedNodes({ flatten: true })
      .forEach((node) => nodeToText(node, strings));
    const label = strings.join(' ');
    // A button needs a name. With no focusHandleLabel the name comes from the
    // row's text, so the role is set here as well as in render().
    if (label) {
      handle.setAttribute('role', 'button');
    } else {
      handle.removeAttribute('role');
    }
    handle.setAttribute('aria-label', label);
    handle.focus();
    return this.shadowRoot?.activeElement === handle;
  }

  private _getHandle(): HTMLElement | null {
    return (
      this.renderRoot?.querySelector<HTMLElement>(
        `.${blockClass}__focus-handle`
      ) ?? null
    );
  }

  private _getDefaultSlot(): HTMLSlotElement | null {
    return (
      this.renderRoot?.querySelector<HTMLSlotElement>('slot:not([name])') ??
      null
    );
  }

  /**
   * Hides the row's content from assistive tech while the handle has focus, so
   * the handle's label is not read a second time. This edits attributes
   * directly. A re-render while the handle has focus can drop that focus.
   */
  private _setContentHidden(hidden: boolean): void {
    this.renderRoot
      .querySelectorAll(`.${blockClass}__byline, .${blockClass}__body`)
      .forEach((el) => {
        if (hidden) {
          el.setAttribute('aria-hidden', 'true');
        } else {
          el.removeAttribute('aria-hidden');
        }
      });
  }

  private _handleFocus = (): void => this._setContentHidden(true);

  private _handleBlur = (): void => this._setContentHidden(false);

  /** Fires a bubbling, composed event so a list can hear it through shadow roots. */
  private _emit<T>(name: string, detail: T): void {
    this.dispatchEvent(
      new CustomEvent<T>(name, { bubbles: true, composed: true, detail })
    );
  }

  private _announceHandle = (): void => {
    const message = this._getHandle()?.getAttribute('aria-label');
    if (message) {
      this._emit<MessageItemShellAnnounceDetail>(
        CDSAIChatMessageItemShell.eventAnnounce,
        { message }
      );
    }
  };

  private _requestMoveFocus(direction: MessageItemShellMoveFocusDirection) {
    this._emit<MessageItemShellMoveFocusDetail>(
      CDSAIChatMessageItemShell.eventMoveFocus,
      { direction }
    );
  }

  /**
   * Home and End are left unbound on purpose. VoiceOver uses them.
   */
  private _handleKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) {
      return;
    }
    switch (event.key) {
      case 'ArrowUp':
        // Stops the scroller moving from the key. Only the focus change
        // should scroll it.
        event.preventDefault();
        this._requestMoveFocus('previous');
        break;
      case 'ArrowDown':
        event.preventDefault();
        this._requestMoveFocus('next');
        break;
      case 'Escape':
        event.preventDefault();
        this._requestMoveFocus('exit');
        break;
      case 'Enter':
      case ' ':
        // Space would otherwise scroll the panel.
        event.preventDefault();
        this._announceHandle();
        break;
      default:
        break;
    }
  };

  render() {
    return html`
      <div
        class="${blockClass}__focus-handle"
        role=${this.focusHandleLabel ? 'button' : nothing}
        tabindex="-1"
        aria-label=${this.focusHandleLabel || nothing}
        @focus=${this._handleFocus}
        @blur=${this._handleBlur}
        @keydown=${this._handleKeyDown}
        @click=${this._announceHandle}></div>
      <div class="${blockClass}__byline" ?hidden=${!this._hasByline}>
        <slot name="byline" @slotchange=${this._handleBylineSlotChange}></slot>
      </div>
      <div
        class="${blockClass}__body ${
          this._hasByline ? `${blockClass}__body--has-byline` : ''
        }">
        <div class="${blockClass}__content">
          <slot></slot>
        </div>
        <div class="${blockClass}__attachment" ?hidden=${!this._hasAttachment}>
          <slot
            name="attachment"
            @slotchange=${this._handleAttachmentSlotChange}></slot>
        </div>
        <div class="${blockClass}__footer" ?hidden=${!this._hasFooter}>
          <slot
            name="footer"
            @slotchange=${this._handleFooterSlotChange}></slot>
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
