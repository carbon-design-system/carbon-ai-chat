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
import commonStyles from '../../globals/scss/common.scss?lit';
import { stylesForHost } from '../../globals/utils/host-styles.js';
import styles from './aichat-workspace-shell.scss?lit';
import { prefix } from '../../globals/settings.js';

/**
 * Workspace Shell Body.
 *
 * @element cds-aichat-workspace-shell-body
 *
 */
class CDSAIChatWorkspaceShellBody extends LitElement {
  static get is() {
    return `${prefix}-aichat-workspace-shell-body`;
  }

  static styles = [commonStyles, stylesForHost(styles, this.is)];

  /**
   * Sets default slot value to body
   */
  @property({ type: String, reflect: true })
  slot = 'body';

  render() {
    return html` <slot></slot> `;
  }
}

export { CDSAIChatWorkspaceShellBody };
export default CDSAIChatWorkspaceShellBody;
