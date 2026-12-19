/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html } from 'lit';
import prefix from '../../../globals/settings.js';
import { carbonElement } from '../../../globals/decorators/carbon-element.js';
import {
  isFocusable,
  tryFocus,
  walkComposedTree,
} from '../../../globals/utils/focus-utils.js';
import styles from './chat-history.scss?lit';

/**
 * Chat History Shell.
 *
 * @element cds-aichat-history-shell
 * @slot header - Represents the header section, containing title, and actions.
 * @slot toolbar - Represents the toolbar area of the chat history component (includes search, new chat button, etc).
 * @slot content - List of the chat history items.
 *
 */
@carbonElement(`${prefix}-history-shell`)
class CDSAIChatHistoryShell extends LitElement {
  connectedCallback() {
    super.connectedCallback();
    this.addEventListener(
      'history-delete-confirm',
      this._handleHistoryDeleteConfirm
    );
    this.addEventListener(
      'history-delete-cancel',
      this._handleHistoryDeleteCancel
    );
  }

  disconnectedCallback() {
    this.removeEventListener(
      'history-delete-confirm',
      this._handleHistoryDeleteConfirm
    );
    this.removeEventListener(
      'history-delete-cancel',
      this._handleHistoryDeleteCancel
    );
    super.disconnectedCallback();
  }

  /**
   * After the app removes the deleted row, move focus to the next row and optionally fire `history-item-selected`
   * when the deleted row was selected (detail from `cds-aichat-history-delete-panel` with `item-id` set).
   * With no row left, focus moves to the toolbar. Focus moves only when it was lost, so focus the
   * app placed elsewhere stays.
   */
  private _handleHistoryDeleteConfirm = (event: Event) => {
    const detail = (event as CustomEvent).detail ?? {};
    const { nextItemId, deletedItemWasSelected } = detail;
    const deletePanel = event.target as HTMLElement;

    this._afterRepaint(() => {
      const nextHost = nextItemId ? this._findItem(nextItemId) : undefined;

      if (!nextHost) {
        if (this._isFocusLost(deletePanel)) {
          this._focusToolbar();
        }
        return;
      }

      if (deletedItemWasSelected) {
        nextHost.dispatchEvent(
          new CustomEvent('history-item-selected', {
            bubbles: true,
            composed: true,
            detail: {
              itemId: nextHost.id,
              itemName: (nextHost as any).name,
              element: nextHost,
            },
          })
        );
      }

      if (this._isFocusLost(deletePanel)) {
        nextHost.focus();
      }
    });
  };

  /**
   * After the app hides the delete panel, return focus to the row it was for.
   */
  private _handleHistoryDeleteCancel = (event: Event) => {
    const deletePanel = event.target as HTMLElement & { itemId?: string };
    const { itemId } = deletePanel;

    this._afterRepaint(() => {
      if (!this._isFocusLost(deletePanel)) {
        return;
      }
      const host = itemId ? this._findItem(itemId) : undefined;
      if (host) {
        host.focus();
      } else {
        this._focusToolbar();
      }
    });
  };

  /**
   * Runs after the app has had two frames to update the list.
   */
  private _afterRepaint(callback: () => void) {
    requestAnimationFrame(() => {
      requestAnimationFrame(callback);
    });
  }

  private _findItem(itemId: string) {
    const tag = `${prefix}-history-panel-item`;
    return Array.from(this.querySelectorAll<HTMLElement>(tag)).find(
      (el) => el.id === itemId
    );
  }

  /**
   * `true` when focus fell to the body or is still in the delete panel, so
   * the shell may move it without taking it from somewhere the app chose.
   */
  private _isFocusLost(deletePanel: HTMLElement) {
    const active = this.ownerDocument.activeElement;
    return (
      !active ||
      active === this.ownerDocument.body ||
      (deletePanel.isConnected && deletePanel.matches(':focus-within'))
    );
  }

  private _focusToolbar() {
    const toolbar = this.querySelector(`${prefix}-history-toolbar`);
    if (!toolbar) {
      return;
    }
    for (const node of walkComposedTree(toolbar, Node.ELEMENT_NODE, (el) =>
      isFocusable(el as Element)
    )) {
      if (tryFocus(node as HTMLElement)) {
        return;
      }
    }
  }

  render() {
    return html` <slot name="header"></slot>
      <slot name="toolbar"></slot>
      <slot name="content"></slot>
      <slot></slot>`;
  }

  static styles = styles;
}

export { CDSAIChatHistoryShell };
export default CDSAIChatHistoryShell;
