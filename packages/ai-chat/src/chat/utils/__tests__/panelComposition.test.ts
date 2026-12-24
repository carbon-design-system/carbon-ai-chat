/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { handleConfirmationOpen } from '../panelComposition.js';
import * as domUtils from '../domUtils.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('prompt open handling', () => {
  it('still announces a prompt that opens before its footer renders', () => {
    const focus = vi.spyOn(domUtils, 'focusOnFirstFocusableElement');
    const announce = vi.fn();
    expect(() =>
      handleConfirmationOpen(new CustomEvent('open'), null, 'Prompt', announce)
    ).not.toThrow();
    expect(focus).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith('Prompt');
  });
});
