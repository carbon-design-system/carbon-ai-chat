/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { consoleError } from '../../sdk/utils/miscUtils';

/** Where focus belongs in the open chat, and how to move it there. */
export interface FocusTarget {
  /**
   * Moves focus to the target. Returns whether it found a place to focus. A
   * target may finish taking focus a frame later, as the rich editor does.
   */
  focus(): boolean;
  /** Whether focus is on the target or inside it now. */
  hasFocus(): boolean;
}

/**
 * Focuses the target, unless focus is already inside it, so a user on a
 * panel's third control stays there.
 *
 * @returns Whether focus is inside the target, or the target found a place to
 * focus.
 */
export function requestFocus(target: FocusTarget | null): boolean {
  try {
    return Boolean(target) && (target.hasFocus() || target.focus());
  } catch (error) {
    consoleError('An error occurred in MainWindow.requestFocus', error);
    return false;
  }
}
