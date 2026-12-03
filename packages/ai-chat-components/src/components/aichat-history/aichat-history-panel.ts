/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { prefix } from '../../globals/settings.js';
import { property } from 'lit/decorators.js';
import CDSSideNav from '@carbon/web-components/es/components/ui-shell/side-nav.js';

import { stylesForHost } from '../../globals/utils/host-styles.js';
import styles from './chat-history.scss?lit';

/**
 * Chat History panel.
 *
 * @element cds-aichat-history-panel
 *
 */
class CDSAIChatHistoryPanel extends CDSSideNav {
  static get is() {
    return `${prefix}-aichat-history-panel`;
  }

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
    super.connectedCallback();
  }

  static styles = stylesForHost(styles, this.is);
}

export { CDSAIChatHistoryPanel };
export default CDSAIChatHistoryPanel;
