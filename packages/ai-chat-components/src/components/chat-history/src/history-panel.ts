/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import prefix from '../../../globals/settings.js';
import { property } from 'lit/decorators.js';
import { carbonElement } from '../../../globals/decorators/carbon-element.js';
import CDSSideNav from '@carbon/web-components/es/components/ui-shell/side-nav.js';

import styles from './chat-history.scss?lit';

/**
 * Chat History panel.
 *
 * @element cds-aichat-history-panel
 *
 */
@carbonElement(`${prefix}-history-panel`)
class CDSAIChatHistoryPanel extends CDSSideNav {
  /**
   * Sets default property from side nav
   */
  @property({ type: Boolean, attribute: 'is-not-child-of-header' })
  isNotChildOfHeader = true;

  /**
   * Sets default property from side nav
   */
  @property({ type: Boolean })
  expanded = true;

  /**
   * `true` to always show the actions menu on all child history panel items.
   * When set, the actions menu will be visible without requiring hover or selection.
   * Individual items can override this with their own `show-actions` attribute.
   */
  @property({ type: Boolean, reflect: true, attribute: 'show-actions' })
  showActions = false;

  connectedCallback() {
    this.setAttribute('collapse-mode', 'fixed');
    // Open item menus are moved into the nearest floating menu container.
    // The panel is a navigation landmark, so a menu is a valid child here;
    // in the items list it would sit among the list items.
    this.setAttribute('data-floating-menu-container', '');
    super.connectedCallback();
    this.addEventListener('keydown', this._handleRowKeyDown);
  }

  disconnectedCallback() {
    this.removeEventListener('keydown', this._handleRowKeyDown);
    super.disconnectedCallback();
  }

  /**
   * Row buttons of the visible history and search items, in order. Rows in a
   * collapsed group or in rename mode are left out.
   */
  private _getRowButtons() {
    const hosts = this.querySelectorAll(
      `${prefix}-history-panel-item:not([rename]), ${prefix}-history-search-item`
    );
    return Array.from(hosts)
      .filter((host) => {
        const menu = host.closest(`${prefix}-history-panel-menu`) as
          (HTMLElement & { expanded?: boolean }) | null;
        return menu?.expanded !== false;
      })
      .map((host) =>
        host.shadowRoot?.querySelector<HTMLButtonElement>(
          'button.cds--side-nav__link'
        )
      )
      .filter((button): button is HTMLButtonElement => Boolean(button));
  }

  /**
   * Up and Down move focus between rows, across groups; Home and End go to
   * the first and last row. Tab order stays as it is.
   */
  private _handleRowKeyDown = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
    if (
      !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key) ||
      altKey ||
      ctrlKey ||
      metaKey ||
      shiftKey
    ) {
      return;
    }
    const rows = this._getRowButtons();
    const index = rows.indexOf(event.composedPath()[0] as HTMLButtonElement);
    if (index === -1) {
      return;
    }
    event.preventDefault();
    const last = rows.length - 1;
    let next = index + (key === 'ArrowDown' ? 1 : -1);
    if (key === 'Home') {
      next = 0;
    } else if (key === 'End') {
      next = last;
    }
    rows[Math.min(last, Math.max(0, next))].focus();
  };

  static styles = styles;
}

export { CDSAIChatHistoryPanel };
export default CDSAIChatHistoryPanel;
