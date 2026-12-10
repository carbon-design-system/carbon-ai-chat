/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html } from 'lit';
import { property, query } from 'lit/decorators.js';
import { prefix } from '../../globals/settings.js';
import commonStyles from '../../globals/scss/common.scss?lit';
import { stylesForHost } from '../../globals/utils/host-styles.js';
import styles from './aichat-workspace-shell-header.scss?lit';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import ChevronDown16 from '@carbon/icons/es/chevron--down/16.js';

/**
 * Workspace Shell Header.
 *
 * @element cds-aichat-workspace-shell-header
 *
 * @slot header-description - Represents the description area in the Header.
 * @slot header-action - Represents the action area in the workspace.
 *
 * @fires {CustomEvent<WorkspaceHeaderToggleEventDetail>} workspace-header-toggle - The workspace details change their open state.
 */
class CDSAIChatWorkspaceShellHeader extends LitElement {
  static get is() {
    return `${prefix}-aichat-workspace-shell-header`;
  }

  static styles = [commonStyles, stylesForHost(styles, this.is)];

  /**
   * Sets default slot value to toolbar
   */
  @property({ type: String, reflect: true })
  slot = 'header';

  /**
   * Sets the Title text for the Toolbar Component
   */
  @property({ type: String, attribute: 'title-text' })
  titleText;

  /**
   * Sets the subTitle text for the Toolbar Component
   */
  @property({ type: String, attribute: 'subtitle-text' })
  subTitleText;

  /**
   * Controls whether the header can be collapsed/expanded.
   * When true, header starts collapsed and can be toggled.
   * When false, header is always fully expanded.
   */
  @property({ type: Boolean, reflect: true })
  collapsible = false;

  /**
   * @internal
   */
  @query('details')
  private _detailsElement?: HTMLDetailsElement;

  firstUpdated() {
    if (this.collapsible && this._detailsElement) {
      this._detailsElement.addEventListener('toggle', this._handleToggle);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._detailsElement) {
      this._detailsElement.removeEventListener('toggle', this._handleToggle);
    }
  }

  /**
   * @internal
   */
  private _handleToggle = () => {
    const isOpen = this._detailsElement?.open || false;
    this.dispatchEvent(
      new CustomEvent<WorkspaceHeaderToggleEventDetail>(
        'workspace-header-toggle',
        {
          detail: { open: isOpen },
          bubbles: true,
          composed: true,
        }
      )
    );
  };

  render() {
    const { titleText, subTitleText, collapsible } = this;

    const headerContent = html`
      ${
        subTitleText &&
        html`
          <h2 class="${prefix}-aichat-workspace-shell__header-sub-title">
            ${subTitleText}
          </h2>
        `
      }
      <slot name="header-description"></slot>
    `;

    if (collapsible) {
      // Collapsible mode: starts closed, can be toggled
      return html`
        <details
          class="${prefix}-aichat-workspace-shell__header-details ${prefix}-aichat-workspace-shell__header-content">
          ${
            titleText &&
            html`
              <summary class="${prefix}-aichat-workspace-shell__header-summary">
                <h1 class="${prefix}-aichat-workspace-shell__header-title">
                  <cds-aichat-truncated-text
                    value=${titleText}
                    lines="1"
                    type="tooltip"></cds-aichat-truncated-text>
                </h1>
                <span class="${prefix}-aichat-workspace-shell__header-chevron">
                  ${iconLoader(ChevronDown16)}
                </span>
              </summary>
            `
          }
          <div class="${prefix}-aichat-workspace-shell__header-content">
            ${headerContent}
            <slot name="header-action"></slot>
          </div>
        </details>
      `;
    }

    // Non-collapsible: render without details/summary
    return html`
      <div class="${prefix}-aichat-workspace-shell__header-content">
        ${
          titleText &&
          html`
            <h1 class="${prefix}-aichat-workspace-shell__header-title">
              <cds-aichat-truncated-text
                value=${titleText}
                lines="1"
                type="tooltip"></cds-aichat-truncated-text>
            </h1>
          `
        }
        ${headerContent}
      </div>
      <slot name="header-action"></slot>
    `;
  }
}

export { CDSAIChatWorkspaceShellHeader };
export default CDSAIChatWorkspaceShellHeader;

/** Describes workspace detail visibility. */
export interface WorkspaceHeaderToggleEventDetail {
  /** Whether the workspace details are open. */
  open: boolean;
}
