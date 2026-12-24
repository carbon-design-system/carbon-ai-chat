/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ChatWidthBreakpoint } from '../../../types/state/AppState.js';

/** The share of the chat's height the autocomplete list may fill. */
const AUTOCOMPLETE_MAX_HEIGHT_RATIO = 0.4;

/** True when the list attaches to the input: every width but wide. */
function isAutocompleteAttached(breakpoint: ChatWidthBreakpoint): boolean {
  return breakpoint !== ChatWidthBreakpoint.WIDE;
}

/** The list's CSS max height for a chat `chatHeight` pixels tall. */
function getAutocompleteMaxHeight(chatHeight: number): string {
  return `${Math.floor(chatHeight * AUTOCOMPLETE_MAX_HEIGHT_RATIO)}px`;
}

export { isAutocompleteAttached, getAutocompleteMaxHeight };
