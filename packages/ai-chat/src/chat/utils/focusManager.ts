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

/**
 * How long to wait for an animation frame before checking focus anyway. A
 * hidden tab runs no frames.
 */
const SETTLE_TIMEOUT_MS = 100;

/**
 * Resolves one animation frame from now, or after a short timeout when no
 * frame comes. The rich editor takes focus a frame after it's asked, and a
 * frame queued after that request runs after it.
 */
function afterFocusSettles(): Promise<void> {
  return new Promise((resolve) => {
    const settle = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      resolve();
    };
    const frame = requestAnimationFrame(settle);
    const timer = setTimeout(settle, SETTLE_TIMEOUT_MS);
  });
}

/**
 * Focuses the target, unless focus is already inside it, then resolves to
 * whether focus is on or inside it once the move settles. Never rejects.
 */
export async function requestFocusResult(
  target: FocusTarget | null
): Promise<boolean> {
  if (!requestFocus(target)) {
    return false;
  }
  await afterFocusSettles();
  try {
    return target.hasFocus();
  } catch (error) {
    consoleError('An error occurred in MainWindow.requestFocus', error);
    return false;
  }
}
