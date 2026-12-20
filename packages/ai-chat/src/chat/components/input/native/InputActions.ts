/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import '@carbon/web-components/es/components/button/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import '@carbon/web-components/es/components/menu/index.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import type { CarbonIcon } from '@carbon/web-components/es/globals/internal/icon-loader-utils.js';
import Add16 from '@carbon/icons/es/add--large/16.js';
import OverflowMenuVertical16 from '@carbon/icons/es/overflow-menu--vertical/16.js';
import { NativeChatView } from '../../shared/NativeChatView';
import type { ToolbarAction } from '../../../../types/config/HeaderConfig';
import {
  connectInputActionsMenu,
  connectInputActionsOverflow,
} from '../../../utils/inputActionsLayout';
import { runToolbarAction } from '../../../utils/runToolbarAction';

type InputActionIconTransform = (
  icon: ToolbarAction['icon'],
  size?: number
) => CarbonIcon;

class InputActions extends NativeChatView {
  static is = `${prefix}-aichat-input-actions`;

  @property({ type: Boolean, attribute: false }) expanded = false;
  @property({ type: Boolean, attribute: false }) disabled = false;
  @property({ attribute: false }) actions: ToolbarAction[] = [];
  @property({ attribute: false }) menuLabel = '';
  @property({ attribute: false }) transformIcon?: InputActionIconTransform;
  @state() private open = false;
  @state() private hiddenCount = 0;
  @state() private measuring = true;
  private row?: HTMLElement;
  private measuredNonFixed = -1;
  private measuredFixed = -1;
  private menu?: HTMLElement;
  private trigger?: HTMLElement;
  private releaseOverflow?: () => void;
  private releaseMenu?: () => void;
  private reportFailure: (error: unknown) => void = () => {};

  connectedCallback() {
    this.style.display = 'contents';
    super.connectedCallback();
  }

  protected onViewConnected() {
    this.reportFailure = this.captureErrorReporter();
    this.own(() => {
      this.releaseOverflow?.();
      this.releaseMenu?.();
      this.releaseOverflow = undefined;
      this.releaseMenu = undefined;
      this.row = undefined;
      this.menu = undefined;
      this.trigger = undefined;
      this.measuredNonFixed = -1;
      this.measuredFixed = -1;
      this.reportFailure = () => {};
    });
  }

  /** Actions that can move into the overflow menu. */
  private get nonFixed() {
    return this.actions.filter((action) => !action.fixed);
  }

  /** Actions that always stay in the row. */
  private get fixed() {
    return this.actions.filter((action) => action.fixed);
  }

  protected updated() {
    if (!this.viewState || !this.isConnected) {
      return;
    }
    this.syncOverflow();
    this.syncMenu();
  }

  /** Re-measures overflow when the row or an action count changes. */
  private syncOverflow() {
    const row = this.querySelector<HTMLElement>(
      '.cds-aichat-input-inline-actions'
    );
    const nonFixed = this.nonFixed.length;
    const fixed = this.fixed.length;
    if (
      row !== this.row ||
      nonFixed !== this.measuredNonFixed ||
      fixed !== this.measuredFixed
    ) {
      this.releaseOverflow?.();
      this.releaseOverflow = undefined;
      this.row = row;
      this.measuredNonFixed = nonFixed;
      this.measuredFixed = fixed;
      if (row) {
        this.releaseOverflow = connectInputActionsOverflow(
          row,
          nonFixed,
          (count) => {
            this.hiddenCount = count;
            if (!count) {
              this.open = false;
            }
          },
          (measuring) => {
            this.measuring = measuring;
          },
          this.reportFailure
        );
      }
    }
  }

  /** Positions the open menu against its trigger when either one changes. */
  private syncMenu() {
    const menu = this.querySelector<HTMLElement>('cds-menu');
    const trigger = this.querySelector<HTMLElement>(
      '[data-input-actions-trigger]'
    );
    if (menu !== this.menu || trigger !== this.trigger) {
      this.releaseMenu?.();
      this.releaseMenu = undefined;
      this.menu = menu;
      this.trigger = trigger;
      if (menu && trigger) {
        this.releaseMenu = connectInputActionsMenu(
          trigger,
          menu,
          this.reportFailure
        );
      }
    }
  }

  private onMenuClosed = (
    event: CustomEvent<{ triggerEventType?: string }>
  ) => {
    this.open = false;
    // Escape closes the menu with focus still inside it, and this update
    // removes the menu. A blur already moved focus, and an activated action
    // owns where focus goes next.
    if (event.detail?.triggerEventType === 'keydown') {
      void this.updateComplete.then(() => {
        if (this.isConnected) {
          this.querySelector<HTMLElement>(
            '[data-input-actions-trigger]'
          )?.focus();
        }
      });
    }
  };

  private activate(action: ToolbarAction, close: boolean) {
    const { serviceManager } = this;
    if (!this.isConnected || !serviceManager) {
      return;
    }
    if (close) {
      this.open = false;
    }
    if (action.href) {
      window.open(action.href, action.target || '_self');
    } else {
      runToolbarAction(
        serviceManager,
        action,
        close ? this.refocusTriggerIfLost : undefined
      );
    }
  }

  /**
   * A failed menu item leaves focus nowhere once its menu closes. Send it back
   * to the trigger, but keep any place the callback moved it to. Checked after
   * the update that removes the menu, which is what drops focus.
   */
  private refocusTriggerIfLost = () => {
    void this.updateComplete.then(() => {
      const active = document.activeElement;
      if (
        this.isConnected &&
        (!active || active === document.body || !active.isConnected)
      ) {
        this.querySelector<HTMLElement>(
          '[data-input-actions-trigger]'
        )?.focus();
      }
    });
  };

  private renderIcon(action: ToolbarAction, slot: string) {
    if (!action.icon) {
      return nothing;
    }
    const icon = this.transformIcon?.(action.icon, 16);
    return icon ? iconLoader(icon, { slot }) : nothing;
  }

  private renderAction(action: ToolbarAction, fixed: boolean) {
    // An action without an icon shows its text in a plain ghost button.
    if (!action.icon) {
      return html`<cds-button
        kind="ghost"
        size="sm"
        ?disabled=${this.disabled || action.disabled}
        data-testid=${ifDefined(action.testId)}
        ?data-fixed=${fixed}
        @click=${() => this.activate(action, false)}
        >${action.text}</cds-button
      >`;
    }
    return html`<cds-icon-button
      kind="ghost"
      size="sm"
      ?disabled=${this.disabled || action.disabled}
      data-testid=${ifDefined(action.testId)}
      ?data-fixed=${fixed}
      @click=${() => this.activate(action, false)}>
      ${this.renderIcon(action, 'icon')}
      <span slot="tooltip-content">${action.text}</span>
    </cds-icon-button>`;
  }

  protected renderView() {
    const { nonFixed, fixed } = this;
    const hidden =
      this.hiddenCount > 0
        ? nonFixed.slice(nonFixed.length - this.hiddenCount)
        : [];
    const menuActions = this.expanded ? hidden : this.actions;
    const trigger = html`<cds-icon-button
      data-input-actions-trigger
      ?data-offset=${this.expanded}
      ?data-hidden=${this.expanded && !this.hiddenCount}
      kind="ghost"
      size="sm"
      ?disabled=${this.disabled}
      data-testid=${this.expanded ? 'cds-aichat-input-actions-overflow-trigger' : 'cds-aichat-input-actions-trigger'}
      @click=${() => {
        this.open = !this.open;
      }}>
      ${iconLoader(this.expanded ? OverflowMenuVertical16 : Add16, { slot: 'icon' })}
      <span slot="tooltip-content">${this.menuLabel}</span>
    </cds-icon-button>`;
    return html`${
      this.expanded
        ? html`<div
            class="cds-aichat-input-inline-actions"
            ?data-measuring=${this.measuring}>
            ${repeat(
              nonFixed,
              (action, index) => action.id ?? index,
              (action) => this.renderAction(action, false)
            )}
            ${trigger}
            ${repeat(
              fixed,
              (action, index) => action.id ?? index,
              (action) => this.renderAction(action, true)
            )}
          </div>`
        : trigger
    }
    ${
      this.open && (!this.expanded || menuActions.length)
        ? html`<cds-menu
            .open=${true}
            .label=${this.menuLabel}
            @cds-menu-closed=${this.onMenuClosed}>
            ${repeat(
              menuActions,
              (action, index) => action.id ?? index,
              (action) =>
                html`<cds-menu-item
                  .label=${action.text}
                  ?disabled=${action.disabled}
                  data-testid=${ifDefined(action.testId)}
                  @click=${() => {
                    // A disabled menu item still gets mouse clicks.
                    if (!action.disabled) {
                      this.activate(action, true);
                    }
                  }}>
                  ${this.renderIcon(action, 'render-icon')}
                </cds-menu-item>`
            )}
          </cds-menu>`
        : nothing
    }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-input-actions': InputActions;
  }
}

export default InputActions;
