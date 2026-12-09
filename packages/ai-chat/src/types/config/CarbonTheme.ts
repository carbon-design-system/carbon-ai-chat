/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The Carbon themes the chat can tell apart when it reads the host page's theme. The chat uses these values
 * internally to choose light or dark styling. Nothing sets them from config, and the package doesn't export them.
 */
export enum CarbonTheme {
  /**
   * Carbon's White theme.
   */
  WHITE = 'white',
  /**
   * Carbon's Gray 10 theme.
   */
  G10 = 'g10',
  /**
   * Carbon's Gray 90 theme.
   */
  G90 = 'g90',
  /**
   * Carbon's Gray 100 theme.
   */
  G100 = 'g100',
}
