/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import '@carbon/ai-chat-components/es/components/aichat-shell/index.js';
import { CDSAILabel } from '@carbon/web-components/es/components/ai-label/index.js';
import { AI_LABEL_SIZE } from '@carbon/web-components/es/components/ai-label/defs.js';
import { POPOVER_ALIGNMENT } from '@carbon/web-components/es/components/popover/defs.js';
import Home16 from '@carbon/icons/es/home/16.js';
import Menu16 from '@carbon/icons/es/menu/16.js';
import type { CarbonIcon } from '@carbon/web-components/es/globals/internal/icon-loader-utils.js';
import type { Action } from '@carbon/ai-chat-components/es/components/aichat-toolbar/aichat-toolbar.js';

import type { AppState } from '../../../types/state/AppState';
import type {
  HeaderConfig,
  ToolbarAction,
} from '../../../types/config/HeaderConfig';
import { WriteableElementName } from '../../../types/instance/WriteableElements';
import type { BusEventHeaderMenuClick } from '../../../types/events/eventBusTypes';
import { NativeChatView } from '../shared/NativeChatView';
import { fireUserEvent } from '../../services/fireUserEvent';
import { shallowEqual } from '../../../sdk/store/appStore';
import { humanAgentDisplayStateOf } from '../../../sdk/store/selectors';
import { isDirectionRTL } from '../../utils/domUtils';
import { observeWriteableElementPresence } from '../../utils/writeableElementPresence';
import {
  mergeHeaderConfig,
  deriveHeaderActions,
  deriveHeaderNavigation,
  type HeaderProps,
} from './headerView';
import { writeableElementsOf } from '../../utils/writeableElements';
import { runToolbarAction } from '../../utils/runToolbarAction';

type HeaderLanguage = Pick<
  AppState['languagePack'],
  | 'homeScreen_returnToHome'
  | 'launcher_isOpen'
  | 'header_overflowMenu_options'
  | 'buttons_restart'
  | 'ai_slug_label'
  | 'ai_slug_title'
  | 'ai_slug_description'
  | 'homeScreen_overflowMenuHomeScreen'
>;

type HeaderIconTransform = (icon: ToolbarAction['icon']) => CarbonIcon;

/**
 * True when there are no previous inputs, or when any input differs by
 * position from the previous list. Keep each list next to the derive call it
 * guards, and add a field to both together.
 */
function inputsChanged(
  previous: readonly unknown[] | undefined,
  next: readonly unknown[]
) {
  return (
    !previous ||
    previous.length !== next.length ||
    next.some((value, index) => !Object.is(value, previous[index]))
  );
}

let defaultAiLabelButtonLabel: string | undefined;

/**
 * Carbon's own AI label name, the fallback when `ai_slug_label` is empty.
 * Carbon exports no constant for it, so one label is built to read it, the
 * first time a header renders rather than at import, which may run where
 * custom elements can't be constructed.
 */
function getDefaultAiLabelButtonLabel() {
  defaultAiLabelButtonLabel ??= new CDSAILabel().buttonLabel;
  return defaultAiLabelButtonLabel;
}

class HeaderView extends NativeChatView implements HeaderProps {
  static is = `${prefix}-aichat-header-view`;

  @property({ attribute: false })
  onClose: HeaderProps['onClose'];

  @property({ attribute: false })
  onRestart?: HeaderProps['onRestart'];

  @property({ attribute: false })
  onToggleHomeScreen: HeaderProps['onToggleHomeScreen'];

  @property({ type: Boolean, attribute: false })
  isHomeScreenActive = false;

  @property({ attribute: false })
  headerConfigOverride?: Partial<HeaderConfig>;

  @property({ attribute: false })
  transformIcon?: HeaderIconTransform;

  private languagePack: HeaderLanguage;
  private derivedHeaderConfig: HeaderConfig;
  private homeScreenIsOn = false;
  private isConnectingOrConnected = false;
  private isOpen = false;
  private isRestarting = false;
  private explainabilityContentPresent = false;
  private actionInputs?: unknown[];
  private actions?: Action[];
  private navigationInputs?: unknown[];
  private navigation?: ReturnType<typeof deriveHeaderNavigation>;
  private readonly fireHeaderMenuClick = (event: BusEventHeaderMenuClick) => {
    fireUserEvent(this.serviceManager, event);
  };

  protected onViewConnected() {
    this.actionInputs = undefined;
    this.actions = undefined;
    this.navigationInputs = undefined;
    this.navigation = undefined;
    this.selectStore(
      (state) => ({
        homeScreen_returnToHome: state.languagePack.homeScreen_returnToHome,
        launcher_isOpen: state.languagePack.launcher_isOpen,
        header_overflowMenu_options:
          state.languagePack.header_overflowMenu_options,
        buttons_restart: state.languagePack.buttons_restart,
        ai_slug_label: state.languagePack.ai_slug_label,
        ai_slug_title: state.languagePack.ai_slug_title,
        ai_slug_description: state.languagePack.ai_slug_description,
        homeScreen_overflowMenuHomeScreen:
          state.languagePack.homeScreen_overflowMenuHomeScreen,
      }),
      (languagePack) => {
        this.languagePack = languagePack;
      },
      shallowEqual
    );
    this.selectStore(
      (state) => state.view.derivedConfig.header,
      (headerConfig) => {
        this.derivedHeaderConfig = headerConfig;
      }
    );
    this.selectStore(
      (state) =>
        Boolean(
          state.config.public.homescreen?.isOn &&
          !state.config.public.homescreen?.disableReturn
        ),
      (homeScreenIsOn) => {
        this.homeScreenIsOn = homeScreenIsOn;
      }
    );
    this.selectChat(
      (state) =>
        humanAgentDisplayStateOf(state.humanAgent).isConnectingOrConnected,
      (isConnectingOrConnected) => {
        this.isConnectingOrConnected = isConnectingOrConnected;
      }
    );
    this.selectStore(
      (state) => state.view.persistedToBrowserStorage.viewState.mainWindow,
      (isOpen) => {
        this.isOpen = isOpen;
      }
    );
    this.selectChat(
      (state) => Boolean(state.isRestarting),
      (isRestarting) => {
        this.isRestarting = isRestarting;
      }
    );
    this.own(
      observeWriteableElementPresence(
        writeableElementsOf(this.serviceManager)[
          WriteableElementName.EXPLAINABILITY_POPOVER_CONTENT
        ],
        (present) => {
          if (present !== this.explainabilityContentPresent) {
            this.explainabilityContentPresent = present;
            this.requestUpdate();
          }
        }
      )
    );
  }

  requestFocus(): boolean {
    if (!this.isConnected || !this.viewState) {
      return false;
    }
    return (
      this.querySelector('cds-aichat-chat-header')?.requestFocus() ?? false
    );
  }

  private updateActions(headerConfig: HeaderConfig): Action[] {
    const inputs = [
      headerConfig?.actions,
      headerConfig?.showRestartButton,
      headerConfig?.hideMinimizeButton,
      headerConfig?.minimizeButtonIconType,
      this.isOpen,
      this.isRestarting,
      this.onClose,
      this.onRestart,
      this.languagePack.launcher_isOpen,
      this.languagePack.buttons_restart,
      this.transformIcon,
    ];
    if (inputsChanged(this.actionInputs, inputs)) {
      this.actionInputs = inputs;
      // `deriveHeaderActions` passes the host's own action objects through, so
      // identity tells them from the chat's, whatever the order.
      const hostActions = new Set<ToolbarAction>(headerConfig?.actions);
      this.actions = deriveHeaderActions({
        headerConfig,
        isOpen: this.isOpen,
        isRestarting: this.isRestarting,
        onClose: this.onClose,
        onRestart: this.onRestart,
        closeButtonLabel: this.languagePack.launcher_isOpen,
        restartButtonLabel: this.languagePack.buttons_restart,
      }).map((action) => ({
        ...action,
        // A host action's failure reaches onError and stops only that action.
        ...(hostActions.has(action) &&
          action.onClick && {
            onClick: () => {
              const { serviceManager } = this;
              if (serviceManager) {
                runToolbarAction(serviceManager, action);
              }
            },
          }),
        icon:
          action.icon && this.transformIcon
            ? this.transformIcon(action.icon)
            : (action.icon as CarbonIcon),
      }));
    }
    return this.actions;
  }

  private updateNavigation(headerConfig: HeaderConfig) {
    const inputs = [
      headerConfig?.menuOptions,
      this.homeScreenIsOn,
      this.isConnectingOrConnected,
      this.isHomeScreenActive,
      this.onToggleHomeScreen,
      this.languagePack.homeScreen_returnToHome,
      this.languagePack.homeScreen_overflowMenuHomeScreen,
    ];
    if (inputsChanged(this.navigationInputs, inputs)) {
      this.navigationInputs = inputs;
      this.navigation = deriveHeaderNavigation({
        headerConfig,
        homeScreenIsOn: this.homeScreenIsOn,
        isConnectingOrConnected: this.isConnectingOrConnected,
        isHomeScreenActive: this.isHomeScreenActive,
        onToggleHomeScreen: this.onToggleHomeScreen,
        backButtonLabel: this.languagePack.homeScreen_returnToHome,
        homeScreenMenuLabel:
          this.languagePack.homeScreen_overflowMenuHomeScreen,
        fireHeaderMenuClick: this.fireHeaderMenuClick,
      });
    }
    return this.navigation;
  }

  protected renderView() {
    const headerConfig = mergeHeaderConfig(
      this.derivedHeaderConfig,
      this.headerConfigOverride
    );
    const actions = this.updateActions(headerConfig);
    const navigation = this.updateNavigation(headerConfig);
    const isRTL = isDirectionRTL();
    const { languagePack } = this;
    const hideDefaultAiLabelContent =
      this.explainabilityContentPresent ||
      headerConfig?.hideDefaultAiLabelContent;
    const showAiSlugContent =
      headerConfig?.showAiLabel !== undefined ? headerConfig.showAiLabel : true;
    const suffix = this.serviceManager.namespace.suffix;

    return html`
      <div
        class=${classMap({
          'cds-aichat--header__container': true,
          'cds-aichat--header-constrain-width':
            headerConfig?.hasContentMaxWidth ?? false,
        })}>
        <cds-aichat-chat-header
          .actions=${actions}
          .overflow=${true}
          .isRTL=${isRTL}
          .headerTitle=${headerConfig?.title ?? undefined}
          .headerName=${headerConfig?.name || undefined}
          .navigationType=${navigation.navigationType}
          .navigationBackIcon=${Home16}
          .navigationBackLabel=${languagePack.homeScreen_returnToHome}
          .navigationBackOnClick=${navigation.backOnClick}
          .navigationOverflowItems=${navigation.overflowItems}
          .navigationOverflowLabel=${languagePack.header_overflowMenu_options}
          .navigationOverflowIcon=${Menu16}
          .navigationOverflowOnClick=${navigation.overflowOnClick}>
          ${
            showAiSlugContent
              ? html`
                  <cds-ai-label
                    slot="decorator"
                    class="cds-aichat--header__slug"
                    size=${AI_LABEL_SIZE.EXTRA_SMALL}
                    .buttonLabel=${languagePack.ai_slug_label || getDefaultAiLabelButtonLabel()}
                    .alignment=${isRTL ? POPOVER_ALIGNMENT.BOTTOM_LEFT : POPOVER_ALIGNMENT.BOTTOM_RIGHT}>
                    <div
                      slot="body-text"
                      id=${`explainabilityPopoverContent${suffix}`}
                      class="cds-aichat--header__slug-explainability-content"
                      data-floating-menu-container>
                      <slot
                        name=${WriteableElementName.EXPLAINABILITY_POPOVER_CONTENT}></slot>
                    </div>
                    ${
                      !hideDefaultAiLabelContent
                        ? html`
                            <div role="dialog" slot="body-text">
                              ${languagePack.ai_slug_label ? html`<p class="cds-aichat--header__slug-label">${languagePack.ai_slug_label}</p>` : nothing}
                              ${languagePack.ai_slug_title ? html`<h4 class="cds-aichat--header__slug-title">${languagePack.ai_slug_title}</h4>` : nothing}
                              <div class="cds-aichat--header__slug-description">
                                <div>${languagePack.ai_slug_description}</div>
                                <div
                                  id=${`aiTooltipAfterDescription${suffix}`}
                                  data-floating-menu-container>
                                  <slot
                                    name=${WriteableElementName.AI_TOOLTIP_AFTER_DESCRIPTION_ELEMENT}></slot>
                                </div>
                              </div>
                            </div>
                          `
                        : nothing
                    }
                    <div
                      slot="actions"
                      id=${`explainabilityPopoverActions${suffix}`}
                      class="cds-aichat--header__slug-explainability-actions"
                      data-floating-menu-container>
                      <slot
                        name=${WriteableElementName.EXPLAINABILITY_POPOVER_ACTIONS}></slot>
                    </div>
                  </cds-ai-label>
                `
              : nothing
          }
          <div
            slot="fixed-actions"
            id=${`headerFixedActionsElement${suffix}`}
            data-floating-menu-container>
            <slot
              name=${WriteableElementName.HEADER_FIXED_ACTIONS_ELEMENT}></slot>
          </div>
        </cds-aichat-chat-header>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-header-view': HeaderView;
  }
}

export default HeaderView;
