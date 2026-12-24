/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Configuration for the built-in launcher.
 *
 * @deprecated Removed in 2.0.0, with the built-in launcher. Use your own launcher instead: set
 * `isOn` to `false` (the one deprecated field you still set on 1.x), render the
 * `cds-aichat-launcher` component or your own button, and open the chat with
 * {@link ChatUIInstance.changeView}.
 *
 * @category Config
 */
interface LauncherConfig {
  /**
   * If the launcher is visible. Defaults to true.
   *
   * @deprecated Removed in 2.0.0, which shows no built-in launcher. Set it to `false` now and use
   * your own launcher, as {@link ChatUIConfig.launcher} describes.
   */
  isOn?: boolean;

  /**
   * Controls whether the unread indicator dot shows even when no human-agent unread count exists.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher. Show the unread state on your own
   * launcher instead, such as with `show-unread-indicator` on the `cds-aichat-launcher` component.
   */
  showUnreadIndicator?: boolean;

  /**
   * Properties specific to the mobile launcher.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher. Configure your own launcher instead.
   */
  mobile?: LauncherCallToActionConfig;

  /**
   * Properties specific to the desktop launcher.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher. Configure your own launcher instead.
   */
  desktop?: LauncherCallToActionConfig;
}

/**
 * Settings for the built-in launcher on phones or on larger screens.
 *
 * @deprecated Removed in 2.0.0, with the built-in launcher.
 *
 * @category Config
 */
interface LauncherCallToActionConfig {
  /**
   * If the launcher will have a call to action expanded state. Defaults to false.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher.
   */
  isOn?: boolean;

  /**
   * The title that will be used by the expanded state of the launcher. If nothing is set in the config then a default
   * translated string will be used.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher.
   */
  title?: string;

  /**
   * The amount of time to wait before extending the launcher. If nothing is set then the default time of
   * 15s will be used.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher.
   */
  timeToExpand?: number;

  /**
   * An optional override of the icon shown on the launcher.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher. Set the icon on your own launcher instead, such as
   * with `launcher-avatar-url` on the `cds-aichat-launcher` component.
   */
  avatarUrlOverride?: string;
}

// The amount of time until the entrance animation is automatically triggered for either launcher.
const TIME_TO_ENTRANCE_ANIMATION_START = 15000;

export {
  LauncherConfig,
  LauncherCallToActionConfig,
  TIME_TO_ENTRANCE_ANIMATION_START,
};
