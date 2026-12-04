/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { expect, fixture, html } from '@open-wc/testing';
import { isHiddenFromFocus } from '../is-hidden-from-focus.js';

describe('isHiddenFromFocus', () => {
  it('is false for an element with no hidden ancestor', async () => {
    const el = await fixture<HTMLElement>(html`<div><p id="x">x</p></div>`);
    expect(isHiddenFromFocus(el.querySelector('#x')!)).to.be.false;
  });

  ['inert', 'aria-hidden="true"'].forEach((attribute) => {
    it(`is true when the element or a light DOM ancestor has ${attribute}`, async () => {
      const wrapper = await fixture<HTMLElement>(
        html`<div><p id="x">x</p></div>`
      );
      const target = wrapper.querySelector<HTMLElement>('#x')!;
      const [name, value = ''] = attribute.replace(/"/g, '').split('=');
      target.setAttribute(name, value);
      expect(isHiddenFromFocus(target)).to.be.true;
      target.removeAttribute(name);
      wrapper.setAttribute(name, value);
      expect(isHiddenFromFocus(target)).to.be.true;
    });
  });

  it('is false for aria-hidden="false"', async () => {
    const el = await fixture<HTMLElement>(
      html`<div aria-hidden="false"><p id="x">x</p></div>`
    );
    expect(isHiddenFromFocus(el.querySelector('#x')!)).to.be.false;
  });

  it('is true when a hidden wrapper sits in the shadow tree the element is slotted into', async () => {
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).innerHTML =
      '<div aria-hidden="true"><slot></slot></div>';
    host.innerHTML = '<p id="x">x</p>';
    document.body.appendChild(host);
    expect(isHiddenFromFocus(host.querySelector('#x')!)).to.be.true;
    host.remove();
  });

  it('is true when the host of the shadow tree it lives in is hidden', async () => {
    const outer = document.createElement('div');
    outer.setAttribute('inert', '');
    const shadow = outer.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<p id="x">x</p>';
    document.body.appendChild(outer);
    expect(isHiddenFromFocus(shadow.querySelector('#x')!)).to.be.true;
    outer.remove();
  });
});
