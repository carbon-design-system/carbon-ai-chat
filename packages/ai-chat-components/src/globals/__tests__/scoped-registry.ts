/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from '@open-wc/testing';
import Processing from '@carbon/ai-chat-components/es/components/aichat-processing/aichat-processing.js';
import Toolbar from '@carbon/ai-chat-components/es/components/aichat-toolbar/aichat-toolbar.js';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';

type RegistryOption = 'customElementRegistry' | 'registry';
let sequence = 0;

export function scopedRegistryTests(option: RegistryOption) {
  let container: HTMLDivElement;
  let registry: CustomElementRegistry;
  let name: string;
  let shadow: ShadowRoot;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    registry = new CustomElementRegistry();
    name = `test-scoped-processing-${++sequence}`;
    shadow = container.attachShadow({ mode: 'open', [option]: registry });
  });

  afterEach(() => container.remove());

  it('renders and updates the same leaf class under global and scoped names', async () => {
    const globalName = `test-global-processing-${sequence}`;
    defineCustomElement(Processing, { name: globalName });
    const ScopedProcessing = defineCustomElement(Processing, {
      name,
      registry,
    });
    const global = document.createElement(globalName) as Processing;
    container.after(global);
    try {
      shadow.innerHTML = `<${name}></${name}>`;
      const scoped = shadow.firstElementChild as Processing;
      expect(registry.get(name)).to.equal(ScopedProcessing);
      expect(customElements.get(name)).to.equal(undefined);
      expect(global).to.be.instanceOf(Processing);
      expect(scoped).to.be.instanceOf(Processing);
      await Promise.all([global.updateComplete, scoped.updateComplete]);
      expect(global.shadowRoot!.querySelector('svg')).not.to.equal(null);
      expect(scoped.shadowRoot!.querySelector('svg')).not.to.equal(null);
      global.setAttribute('loop', '');
      scoped.setAttribute('loop', '');
      await Promise.all([global.updateComplete, scoped.updateComplete]);
      expect(global.loop).to.equal(true);
      expect(scoped.loop).to.equal(true);
      expect(global.shadowRoot!.querySelector('.linear')).not.to.equal(null);
      expect(scoped.shadowRoot!.querySelector('.linear')).not.to.equal(null);
      const outside = document.createElement(name);
      shadow.append(outside);
      expect(outside).not.to.be.instanceOf(Processing);
      expect(outside.shadowRoot).to.equal(null);
    } finally {
      global.remove();
    }
  });

  it('keeps a composite component’s own shadow children on the global registry', async () => {
    class PrivateCopyButton extends HTMLElement {}
    registry.define('cds-copy-button', PrivateCopyButton);
    const toolbarName = `test-scoped-toolbar-${sequence}`;
    defineCustomElement(Toolbar, { name: toolbarName, registry });
    shadow.innerHTML = `<${toolbarName}></${toolbarName}>`;
    const toolbar = shadow.firstElementChild as Toolbar;
    toolbar.actions = [{ text: 'Copy', feedback: 'Copied', onClick: () => {} }];
    await toolbar.updateComplete;
    const copyButton = toolbar.shadowRoot!.querySelector('cds-copy-button');
    expect(copyButton).to.be.instanceOf(customElements.get('cds-copy-button')!);
    expect(copyButton).not.to.be.instanceOf(PrivateCopyButton);
  });

  it('does not activate a private definition with the other attachShadow option', () => {
    defineCustomElement(Processing, { name, registry });
    const otherHost = document.createElement('div');
    container.after(otherHost);
    const otherOption =
      option === 'registry' ? 'customElementRegistry' : 'registry';
    try {
      // A native engine rejects the shim registry when the wrong native key reaches it.
      if (
        option === 'registry' &&
        'customElementRegistry' in ShadowRoot.prototype
      ) {
        expect(() =>
          otherHost.attachShadow({ mode: 'open', [otherOption]: registry })
        ).to.throw(TypeError);
      } else {
        const wrongRoot = otherHost.attachShadow({
          mode: 'open',
          [otherOption]: registry,
        });
        wrongRoot.innerHTML = `<${name}></${name}>`;
        expect(wrongRoot.firstElementChild).not.to.be.instanceOf(Processing);
        expect(wrongRoot.firstElementChild!.shadowRoot).to.equal(null);
      }
    } finally {
      otherHost.remove();
    }
  });
}
