/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { expect } from 'vitest';
import { isHiddenFromFocus } from '../is-hidden-from-focus.js';

describe('isHiddenFromFocus', () => {
  it('is true when a hidden wrapper sits in the shadow tree the element is slotted into', async () => {
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).innerHTML =
      '<div aria-hidden="true"><slot></slot></div>';
    host.innerHTML = '<p id="x">x</p>';
    document.body.appendChild(host);
    expect(isHiddenFromFocus(host.querySelector('#x')!)).toBe(true);
    host.remove();
  });
});
