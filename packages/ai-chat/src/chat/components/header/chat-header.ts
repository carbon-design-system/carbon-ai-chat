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
import '@carbon/ai-chat-components/es/components/aichat-truncated-text/index.js';
import {
  activateOverflowMenuItem,
  stopMenuClickPropagation,
  suppressMenuItemSpaceScroll,
} from '@carbon/ai-chat-components/es/globals/utils/menu-item-activation.js';
import { CDSAILabel } from '@carbon/web-components/es/components/ai-label/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import '@carbon/web-components/es/components/menu/index.js';
import '@carbon/web-components/es/components/overflow-menu/index.js';
import { AI_LABEL_SIZE } from '@carbon/web-components/es/components/ai-label/defs.js';
import { POPOVER_ALIGNMENT } from '@carbon/web-components/es/components/popover/defs.js';
import Home16 from '@carbon/icons/es/home/16.js';
import Menu16 from '@carbon/icons/es/menu/16.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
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
import { PageObjectId } from '../../../testing/PageObjectId';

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

type HeaderNavigation = ReturnType<typeof deriveHeaderNavigation>;

// The tooltip settings the header's navigation controls have always used.
const NAVIGATION_TOOLTIP = {
  alignment: 'end',
  position: 'right',
  enterDelayMs: '0',
  leaveDelayMs: '0',
};

/**
 * The header title and name, slotted into the header's `title` slot as one
 * line that shows the whole text in a tooltip when it's cut off.
 */
function renderTitle(title: string, name: string, isRTL: boolean) {
  if (!title && !name) {
    return nothing;
  }
  return html`<cds-aichat-truncated-text
    slot="title"
    lines="1"
    type="tooltip"
    align=${isRTL ? 'bottom-end' : 'bottom-start'}
    value=${[title, name].filter(Boolean).join(' ')}
    >${
      title
        ? html`<span data-testid=${PageObjectId.HEADER_TITLE}>${title}</span>`
        : nothing
    }
    ${
      name
        ? html`<span
            class="cds-aichat--header__name"
            data-testid=${PageObjectId.HEADER_NAME}
            >${name}</span
          >`
        : nothing
    }</cds-aichat-truncated-text
  >`;
}

/**
 * The back button or overflow menu, slotted into the header's `navigation`
 * slot.
 */
function renderNavigation(
  navigation: HeaderNavigation,
  backLabel: string,
  overflowLabel: string,
  isRTL: boolean
) {
  if (navigation.navigationType === 'back') {
    return html`<div slot="navigation" class="cds-aichat--header__navigation">
      <cds-icon-button
        kind="ghost"
        size="md"
        tooltip-alignment=${NAVIGATION_TOOLTIP.alignment}
        tooltip-position=${NAVIGATION_TOOLTIP.position}
        enter-delay-ms=${NAVIGATION_TOOLTIP.enterDelayMs}
        leave-delay-ms=${NAVIGATION_TOOLTIP.leaveDelayMs}
        @click=${navigation.backOnClick}>
        ${iconLoader(Home16, { slot: 'icon' })}
        <span slot="tooltip-content">${backLabel}</span>
      </cds-icon-button>
    </div>`;
  }
  if (
    navigation.navigationType === 'overflow' &&
    navigation.overflowItems?.length
  ) {
    return html`<div
      slot="navigation"
      class="cds-aichat--header__navigation cds-aichat--header__overflow-wrapper">
      <cds-overflow-menu
        autoalign
        align=${isRTL ? 'left' : 'right'}
        menu-alignment="bottom-start"
        tooltip-alignment=${NAVIGATION_TOOLTIP.alignment}
        tooltip-position=${NAVIGATION_TOOLTIP.position}
        enter-delay-ms=${NAVIGATION_TOOLTIP.enterDelayMs}
        leave-delay-ms=${NAVIGATION_TOOLTIP.leaveDelayMs}
        @click=${navigation.overflowOnClick}>
        ${iconLoader(Menu16, {
          class: 'cds-aichat--header__overflow-icon',
          slot: 'icon',
        })}
        <span slot="tooltip-content">${overflowLabel}</span>
        <cds-menu @click=${stopMenuClickPropagation}>
          ${navigation.overflowItems.map(
            (item) => html`
              <cds-menu-item
                label=${item.text}
                ?disabled=${item.disabled}
                data-testid=${item.testId || nothing}
                @keydown=${suppressMenuItemSpaceScroll}
                @click=${() => activateOverflowMenuItem(item)}>
              </cds-menu-item>
            `
          )}
        </cds-menu>
      </cds-overflow-menu>
    </div>`;
  }
  return nothing;
}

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
  private navigation?: HeaderNavigation;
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
          data-testid=${PageObjectId.CHAT_HEADER}
          .actions=${actions}
          .overflow=${true}
          .isRTL=${isRTL}>
          ${renderNavigation(
            navigation,
            languagePack.homeScreen_returnToHome,
            languagePack.header_overflowMenu_options,
            isRTL
          )}
          ${renderTitle(headerConfig?.title, headerConfig?.name, isRTL)}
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
