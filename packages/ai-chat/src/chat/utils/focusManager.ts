/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { IS_MOBILE } from '../../sdk/utils/browserUtils';
import { doFocus } from './domUtils';
import { consoleError } from '../../sdk/utils/miscUtils';
import type { HasRequestFocus } from '../../types/utilities/HasRequestFocus';

export interface FocusManagerOptions {
  catastrophicErrorPanelIsOpen: boolean;
  showDisclaimer: boolean;
  iFramePanelIsOpen: boolean;
  viewSourcePanelIsOpen: boolean;
  customPanelIsOpen: boolean;
  responsePanelIsOpen: boolean;
  catastrophicErrorPanel: HasRequestFocus | null;
  disclaimer: HTMLElement | null;
  iframePanel: HasRequestFocus | null;
  viewSourcePanel: HasRequestFocus | null;
  customPanel: HasRequestFocus | null;
  responsePanel: HasRequestFocus | null;
  input: HasRequestFocus | null;
}

/**
 * Focuses the best place in the open chat.
 *
 * @returns Whether it found a place to focus. A target may finish taking focus
 * a frame later, as the rich editor does.
 */
export function requestFocus(options: FocusManagerOptions): boolean {
  try {
    if (options.catastrophicErrorPanelIsOpen) {
      return options.catastrophicErrorPanel?.requestFocus() === true;
    }
    if (options.showDisclaimer) {
      // True only when focus lands on the accept button, so false while it's
      // disabled.
      return doFocus(options.disclaimer);
    }
    let target: HasRequestFocus | null;
    if (options.iFramePanelIsOpen) {
      target = options.iframePanel;
    } else if (options.viewSourcePanelIsOpen) {
      target = options.viewSourcePanel;
    } else if (options.customPanelIsOpen) {
      target = options.customPanel;
    } else if (options.responsePanelIsOpen) {
      target = options.responsePanel;
    } else if (IS_MOBILE) {
      // On a phone, focusing the input opens the on-screen keyboard.
      return false;
    } else {
      target = options.input;
    }
    return target?.requestFocus() === true;
  } catch (error) {
    consoleError('An error occurred in MainWindow.requestFocus', error);
    return false;
  }
}
