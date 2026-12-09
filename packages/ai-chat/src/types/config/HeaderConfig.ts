/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ToolbarAction as _ToolbarAction } from '@carbon/ai-chat-components/es/react/toolbar.js';

/**
 * A single custom action button, used by both the chat header toolbar
 * ({@link HeaderConfig.actions}) and the chat input actions row
 * ({@link InputConfig.actions}). Carries the icon, accessible `text` (also the
 * tooltip), an `onClick` handler or `href` link, and optional `disabled` /
 * `danger` / `divider` flags. Set `fixed: true` to keep the action visible
 * rather than collapsing into the overflow menu when space is tight.
 *
 * In an overflow menu, `href` opens the URL on activation. Items announce
 * as menu items and lack native link actions, including middle-click and
 * copying the link address.
 *
 * To render the action as a two-state toggle, set `isSelected`. When
 * `isSelected` is `true` or `false`, the button renders with `aria-pressed`
 * and a visible pressed treatment. Omitting `isSelected` entirely leaves the
 * action as a plain button with no toggle semantics — `undefined` is
 * intentionally distinct from `false`.
 *
 * @category Config
 * @interface
 */
export type ToolbarAction = _ToolbarAction;

/**
 * A single menu option.
 *
 * @category Config
 */
export interface CustomMenuOption {
  /**
   * The text to display for the menu option.
   */
  text: string;

  /**
   * The callback handler to call when the option is selected.
   * Provide either this or `href`, but not both.
   */
  handler?: () => void;

  /**
   * The URL to navigate to when the option is selected.
   * Provide either this or `handler`, but not both. Menu items lack the native
   * link role, middle-click, and copy-link-address actions.
   *
   * Selecting a link option navigates without firing a {@link BusEventType.HEADER_MENU_CLICK} event.
   */
  href?: string;

  /**
   * The target attribute for the link when using `href`.
   * Defaults to "_self" if not specified.
   * Common values: "_self", "_blank", "_parent", "_top"
   */
  target?: string;

  /**
   * If true, the menu option will be disabled and cannot be selected.
   */
  disabled?: boolean;

  /**
   * A `data-testid` attribute for the menu option, so tests can find it.
   *
   * @experimental
   * @deprecated In tests, select the menu option by its visible text instead.
   * Removed in a 2.x minor release.
   */
  testId?: string;
}

/**
 * @category Config
 */
export enum MinimizeButtonIconType {
  /**
   * This shows an "X" icon.
   */
  CLOSE = 'close',

  /**
   * This shows a "-" icon.
   */
  MINIMIZE = 'minimize',

  /**
   * This shows an icon that indicates that the Carbon AI Chat can be collapsed into a side panel.
   */
  SIDE_PANEL_LEFT = 'side-panel-left',

  /**
   * This shows an icon that indicates that the Carbon AI Chat can be collapsed into a side panel.
   */
  SIDE_PANEL_RIGHT = 'side-panel-right',

  /**
   * This shows an icon that indicates that the Carbon AI Chat can be collapsed into a side panel.
   */
  SIDE_PANEL_DOWN = 'side-panel-down',
}

/**
 * Configuration for the main header of the chat.
 *
 * @category Config
 */
export interface HeaderConfig {
  /**
   * If the chat should supply its own header. Can be false if you have a fullscreen chat or one embedded into a page and
   * you want to only make use of the main application header. Defaults to true.
   *
   * Also applies when `WriteableElementName.CUSTOM_HEADER` is present — `isOn: false` hides the
   * header area whether or not host content has replaced it.
   */
  isOn?: boolean;

  /**
   * Indicates the icon to use for the close button in the header.
   */
  minimizeButtonIconType?: MinimizeButtonIconType;

  /**
   * Hide the ability to minimize the Carbon AI Chat.
   */
  hideMinimizeButton?: boolean;

  /**
   * If true, shows the restart conversation button in the header of home screen and main chat.
   */
  showRestartButton?: boolean;

  /**
   * The chat header title.
   */
  title?: string;

  /**
   * The name displayed after the title.
   */
  name?: string;

  /**
   * All the currently configured custom menu options.
   */
  menuOptions?: CustomMenuOption[];

  /**
   * Controls whether to show the AI label/slug in the header. Defaults to true.
   *
   * There is currently no version of this that does not include the AI theme
   * blue gradients.
   */
  showAiLabel?: boolean;

  /**
   * Controls whether the default AI label content should be hidden.
   * The default content is only meant to serve as a placeholder and should be
   * replaced with custom content using:
   * {@link WriteableElementName.EXPLAINABILITY_POPOVER_CONTENT} and
   * {@link WriteableElementName.EXPLAINABILITY_POPOVER_ACTIONS}.
   * When set to true, all the default ai label content including the deprecated
   * {@link WriteableElementName.AI_TOOLTIP_AFTER_DESCRIPTION_ELEMENT}
   * writeable element will be removed.
   *
   * @deprecated The default popover body content is now hidden automatically
   * when {@link WriteableElementName.EXPLAINABILITY_POPOVER_CONTENT} contains
   * meaningful content. Setting this property explicitly is no longer necessary
   * and support for it will be removed in a future release.
   *
   * @default false
   */
  hideDefaultAiLabelContent?: boolean;

  /**
   * Controls whether the header should be constrained to the messages max width
   * (--cds-aichat-messages-max-width) or go full width. When true, the header
   * will be constrained to match the message width. When false (default), the
   * header will span the full width of the chat container.
   *
   * @default false
   */
  hasContentMaxWidth?: boolean;

  /**
   * Custom actions to display in the header toolbar. These actions can overflow
   * into a menu when space is limited.
   *
   * The icon property accepts CarbonIcon objects (from @carbon/web-components) or
   * React icon components (from @carbon/icons-react).
   *
   * Built-in buttons (restart, close) will be appended after these custom actions if
   * configured to be shown. You can, of course, disabled those OOTB icons and replace
   * them with your own.
   *
   * An `onClick` may be `async`. If it throws, or the promise it returns rejects, the chat
   * calls {@link PublicConfig.onError} once with {@link OnErrorType.INTEGRATION_ERROR} and
   * `otherData: { error, action }`, where `error` is what was thrown or rejected and `action`
   * is a copy of the entry the user activated, so match it by its `id`. Only that action stops; the header and its other
   * actions keep working.
   */
  actions?: ToolbarAction[];
}
