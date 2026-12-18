/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from '@open-wc/testing';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';

let sequence = 0;
function nextName(): string {
  return `test-register-${++sequence}`;
}

// These cases change `process` at run time. The browser project can't run
// them: Vite replaces `process.env.NODE_ENV` when it serves a module.
describe('defineCustomElement', () => {
  let originalProcess: PropertyDescriptor | undefined;
  let originalWarn: typeof console.warn;
  let warnings: unknown[][];

  beforeEach(() => {
    originalProcess = Object.getOwnPropertyDescriptor(globalThis, 'process');
    Object.defineProperty(globalThis, 'process', {
      configurable: true,
      writable: true,
      value: { env: { NODE_ENV: 'development' } },
    });
    originalWarn = console.warn;
    warnings = [];
    console.warn = (...args) => warnings.push(args);
  });

  afterEach(() => {
    console.warn = originalWarn;
    if (originalProcess) {
      Object.defineProperty(globalThis, 'process', originalProcess);
    } else {
      Reflect.deleteProperty(globalThis, 'process');
    }
  });

  for (const mode of ['production', undefined]) {
    it(`does not warn on collisions when NODE_ENV is ${String(mode)}`, () => {
      process.env.NODE_ENV = mode;
      const name = nextName();
      class First extends HTMLElement {}
      class Attempted extends HTMLElement {}
      defineCustomElement(First, { name });
      expect(defineCustomElement(Attempted, { name })).to.equal(Attempted);
      expect(customElements.get(name)).to.equal(First);
      expect(warnings).to.have.length(0);
    });
  }

  it('keeps the first class without throwing when process is absent', () => {
    Reflect.deleteProperty(globalThis, 'process');
    const name = nextName();
    class First extends HTMLElement {}
    class Attempted extends HTMLElement {}
    defineCustomElement(First, { name });
    expect(defineCustomElement(Attempted, { name })).to.equal(Attempted);
    expect(customElements.get(name)).to.equal(First);
    expect(warnings).to.have.length(0);
  });

  it('registers an alias subclass in happy-dom, which throws a plain error on reuse', () => {
    class Example extends HTMLElement {
      static is = nextName();
    }
    defineCustomElement(Example);
    const name = nextName();
    const Alias = defineCustomElement(Example, { name });
    expect(Alias).not.to.equal(Example);
    expect(customElements.get(name)).to.equal(Alias);
    expect(customElements.get(Example.is)).to.equal(Example);
    expect(new Alias()).to.be.instanceOf(Example);
  });
});
