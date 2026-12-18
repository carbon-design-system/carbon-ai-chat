/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html } from 'lit';
import { property, state } from 'lit/decorators.js';
import '@carbon/web-components/es/components/button/index.js';
import { CarbonIcon } from '@carbon/web-components/es/globals/internal/icon-loader-utils.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import { BUTTON_KIND } from '@carbon/web-components/es/components/button/button.js';
import { prefix } from '../../globals/settings.js';
import commonStyles from '../../globals/scss/common.scss?lit';
import { stylesForHost } from '../../globals/utils/host-styles.js';
import styles from './aichat-workspace-shell-footer.scss?lit';

export type Action = {
  label: string;
  id?: string;
  kind?: BUTTON_KIND;
  disabled?: boolean;
  payload?: unknown;
  icon?: CarbonIcon;
};

/**
 * Workspace Shell Footer.
 * @element cds-aichat-workspace-shell-footer
 * @fires {CustomEvent<Action>} cds-aichat-workspace-shell-footer-clicked - A footer action is activated.
 */
class CDSAIChatWorkspaceShellFooter extends LitElement {
  static get is() {
    return `${prefix}-aichat-workspace-shell-footer`;
  }

  static styles = [commonStyles, stylesForHost(styles, this.is)];

  /**
   * @internal
   */
  private _ro!: ResizeObserver;

  /**
   * @internal
   */
  @state()
  private _isStacked = false;

  /**
   * Sets default slot value to footer
   */
  @property({ type: String, reflect: true })
  slot = 'footer';

  /** Actions rendered in the workspace footer. */
  @property({ type: Array, reflect: false })
  actions: Action[] = [];

  connectedCallback() {
    super.connectedCallback();
    this.setAttribute('data-rounded', 'bottom');

    // Observe component's own size changes
    // Use requestAnimationFrame to avoid ResizeObserver loop errors
    this._ro = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        this._updateStacked();
      });
    });
    this._ro.observe(this);
  }

  updated(changedProps: Map<string, any>) {
    if (changedProps.has('actions')) {
      if (this.actions.length === 3) {
        this.classList.add(
          `${prefix}-aichat-workspace-shell-footer__three-buttons`
        );
      } else {
        this.classList.remove(
          `${prefix}-aichat-workspace-shell-footer__three-buttons`
        );
      }
    }
    // Sync to host data attribute
    if (this._isStacked) {
      this.setAttribute('data-stacked', '');
    } else {
      this.removeAttribute('data-stacked');
    }
  }

  render() {
    const sorted = this._sortActions(this.actions);
    return html`
      ${sorted.map((action) => {
        return html`
          <cds-button
            kind=${action.kind}
            ?disabled=${action.disabled}
            size="2xl"
            @click=${() => this.handleAction(action)}>
            ${action.label}
            ${action.icon && iconLoader(action.icon, { slot: 'icon' })}
          </cds-button>
        `;
      })}
    `;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._ro?.disconnect();
  }

  private handleAction(action: Action) {
    const init = {
      bubbles: true,
      composed: true,
      detail: action,
    };
    this.dispatchEvent(
      new CustomEvent<Action>(
        (this.constructor as typeof CDSAIChatWorkspaceShellFooter)
          .eventButtonClick,
        init
      )
    );
  }

  private _updateStacked() {
    const shouldStack = this.offsetWidth < 671;

    if (shouldStack !== this._isStacked) {
      this._isStacked = shouldStack;

      // Force re-render so actions get sorted again
      this.requestUpdate();
    }
  }

  private _sortActions(actions: Action[]) {
    const rank = (action: Action) => {
      const kind = action.kind ?? 'primary';
      return (
        {
          ghost: 1,
          'danger--ghost': 2,
          tertiary: 3,
          danger: 5,
          primary: 6,
        }[kind] ?? 4
      );
    };

    return [...actions].sort((a, b) => {
      const diff = rank(a) - rank(b);
      return this._isStacked ? -diff : diff;
    });
  }

  /**
   * The name of the custom event fired when footer buttons are clicked.
   */

  static get eventButtonClick() {
    return `${prefix}-aichat-workspace-shell-footer-clicked`;
  }
}

export { CDSAIChatWorkspaceShellFooter };
export default CDSAIChatWorkspaceShellFooter;
