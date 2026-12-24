/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect } from '@open-wc/testing';
import '@carbon/web-components/es/components/overflow-menu/index.js';
import {
  getDeepActiveElement,
  isElementInvisible,
  isFocusable,
  tryFocus,
  walkComposedTree,
  getFirstAndLastFocusableChildren,
  focusElementAfterRepaint,
} from '../focus-utils.js';

/** Defines a test element once: the registry keeps it for the page's life. */
function defineOnce(name: string, element: CustomElementConstructor) {
  if (!customElements.get(name)) {
    customElements.define(name, element);
  }
}

describe('focus-utils', function () {
  describe('isElementInvisible', function () {
    it('should return false for visible elements', async () => {
      const el = await fixture<HTMLDivElement>(html`<div>Visible</div>`);
      expect(isElementInvisible(el)).to.be.false;
    });

    it('should return true for elements with display:none', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div style="display: none;">Hidden</div>`
      );
      expect(isElementInvisible(el)).to.be.true;
    });

    it('should return true for elements with visibility:hidden', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div style="visibility: hidden;">Hidden</div>`
      );
      expect(isElementInvisible(el)).to.be.true;
    });

    it('should return true for elements with hidden attribute', async () => {
      const el = await fixture<HTMLDivElement>(html`<div hidden>Hidden</div>`);
      expect(isElementInvisible(el)).to.be.true;
    });

    it('should return true for elements with disabled attribute', async () => {
      const el = await fixture<HTMLButtonElement>(
        html`<button disabled>Disabled</button>`
      );
      expect(isElementInvisible(el)).to.be.true;
    });

    it('should return true for elements with inert attribute', async () => {
      const el = await fixture<HTMLDivElement>(html`<div inert>Inert</div>`);
      expect(isElementInvisible(el)).to.be.true;
    });

    it('should return true for elements with aria-hidden=true', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div aria-hidden="true">Hidden</div>`
      );
      expect(isElementInvisible(el)).to.be.true;
    });

    it('should return false for dialog elements by default (exception)', async () => {
      const el = await fixture<HTMLDialogElement>(
        html`<dialog hidden>Dialog</dialog>`
      );
      expect(isElementInvisible(el)).to.be.false;
    });

    it('should return false for popover elements by default (exception)', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div popover hidden>Popover</div>`
      );
      expect(isElementInvisible(el)).to.be.false;
    });

    it('should respect custom exceptions', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div class="custom" hidden>Custom</div>`
      );
      expect(isElementInvisible(el, ['.custom'])).to.be.false;
    });

    it('should return false for non-HTMLElement', async () => {
      const el = document.createTextNode('text');
      expect(isElementInvisible(el as any)).to.be.false;
    });

    it('should return false for null/undefined', async () => {
      expect(isElementInvisible(null as any)).to.be.false;
      expect(isElementInvisible(undefined as any)).to.be.false;
    });
  });

  describe('isFocusable', function () {
    it('should return true for anchor with href', async () => {
      const el = await fixture<HTMLAnchorElement>(
        html`<a href="#test">Link</a>`
      );
      expect(isFocusable(el)).to.be.true;
    });

    it('should return false for anchor without href', async () => {
      const el = await fixture<HTMLAnchorElement>(html`<a>Not a link</a>`);
      expect(isFocusable(el)).to.be.false;
    });

    it('should return true for enabled button', async () => {
      const el = await fixture<HTMLButtonElement>(html`<button>Click</button>`);
      expect(isFocusable(el)).to.be.true;
    });

    it('should return false for disabled button', async () => {
      const el = await fixture<HTMLButtonElement>(
        html`<button disabled>Disabled</button>`
      );
      expect(isFocusable(el)).to.be.false;
    });

    it('should return true for enabled input', async () => {
      const el = await fixture<HTMLInputElement>(html`<input type="text" />`);
      expect(isFocusable(el)).to.be.true;
    });

    it('should return false for disabled input', async () => {
      const el = await fixture<HTMLInputElement>(
        html`<input type="text" disabled />`
      );
      expect(isFocusable(el)).to.be.false;
    });

    it('should return true for enabled select', async () => {
      const el = await fixture<HTMLSelectElement>(
        html`<select>
          <option>Option</option>
        </select>`
      );
      expect(isFocusable(el)).to.be.true;
    });

    it('should return true for enabled textarea', async () => {
      const el = await fixture<HTMLTextAreaElement>(
        html`<textarea></textarea>`
      );
      expect(isFocusable(el)).to.be.true;
    });

    it('should return true for elements with tabindex=0', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div tabindex="0">Focusable</div>`
      );
      expect(isFocusable(el)).to.be.true;
    });

    it('should return false for elements with negative tabindex', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div tabindex="-1">Not focusable</div>`
      );
      expect(isFocusable(el)).to.be.false;
    });

    it('should return true for contentEditable elements', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div contenteditable="true">Editable</div>`
      );
      expect(isFocusable(el)).to.be.true;
    });

    it('should return true for details element', async () => {
      const el = await fixture<HTMLDetailsElement>(
        html`<details><summary>Summary</summary></details>`
      );
      expect(isFocusable(el)).to.be.true;
    });

    it('should return true for iframe', async () => {
      const el = await fixture<HTMLIFrameElement>(html`<iframe></iframe>`);
      expect(isFocusable(el)).to.be.true;
    });

    it('should return false for disabled custom element', async () => {
      const el = await fixture<HTMLElement>(
        html`<custom-element disabled></custom-element>`
      );
      expect(isFocusable(el)).to.be.false;
    });

    it('should return false for custom element with aria-disabled', async () => {
      const el = await fixture<HTMLElement>(
        html`<custom-element aria-disabled="true"></custom-element>`
      );
      expect(isFocusable(el)).to.be.false;
    });

    it('should return false for non-HTMLElement', async () => {
      const el = document.createTextNode('text');
      expect(isFocusable(el as any)).to.be.false;
    });

    it('should return false for regular div without tabindex', async () => {
      const el = await fixture<HTMLDivElement>(html`<div>Not focusable</div>`);
      expect(isFocusable(el)).to.be.false;
    });
  });

  describe('getDeepActiveElement', function () {
    it('should return the active element when no shadow DOM', async () => {
      const el = await fixture<HTMLButtonElement>(html`<button>Click</button>`);
      el.focus();
      expect(getDeepActiveElement()).to.equal(el);
    });

    it('returns the body when no element has focus', async () => {
      const el = await fixture<HTMLButtonElement>(html`<button>Click</button>`);
      el.focus();
      expect(getDeepActiveElement()).to.equal(el);

      el.blur();

      // The browser moves focus to the body, so the result isn't null.
      expect(getDeepActiveElement()).to.equal(document.body);
    });

    it('should traverse into shadow DOM to find focused element', async () => {
      // Create a custom element with shadow DOM
      class TestElement extends HTMLElement {
        constructor() {
          super();
          const shadow = this.attachShadow({ mode: 'open' });
          const button = document.createElement('button');
          button.textContent = 'Shadow Button';
          button.id = 'shadow-btn';
          shadow.appendChild(button);
        }
      }
      defineOnce('test-shadow-element', TestElement);

      const container = await fixture<HTMLDivElement>(html`
        <div>
          <test-shadow-element></test-shadow-element>
        </div>
      `);

      const testElement = container.querySelector(
        'test-shadow-element'
      ) as TestElement;
      const shadowButton = testElement.shadowRoot?.querySelector(
        '#shadow-btn'
      ) as HTMLButtonElement;

      shadowButton.focus();
      const deepActive = getDeepActiveElement();
      expect(deepActive).to.equal(shadowButton);
    });

    it('should handle nested shadow DOM', async () => {
      // Create nested custom elements with shadow DOM
      class InnerElement extends HTMLElement {
        constructor() {
          super();
          const shadow = this.attachShadow({ mode: 'open' });
          const input = document.createElement('input');
          input.type = 'text';
          input.id = 'inner-input';
          shadow.appendChild(input);
        }
      }
      defineOnce('test-inner-element', InnerElement);

      class OuterElement extends HTMLElement {
        constructor() {
          super();
          const shadow = this.attachShadow({ mode: 'open' });
          const inner = document.createElement('test-inner-element');
          shadow.appendChild(inner);
        }
      }
      defineOnce('test-outer-element', OuterElement);

      const container = await fixture<HTMLDivElement>(html`
        <div>
          <test-outer-element></test-outer-element>
        </div>
      `);

      const outerElement = container.querySelector(
        'test-outer-element'
      ) as OuterElement;
      const innerElement = outerElement.shadowRoot?.querySelector(
        'test-inner-element'
      ) as InnerElement;
      const input = innerElement.shadowRoot?.querySelector(
        '#inner-input'
      ) as HTMLInputElement;

      input.focus();
      const deepActive = getDeepActiveElement();
      expect(deepActive).to.equal(input);
    });

    it('should handle slotted elements', async () => {
      // Create a custom element that uses slots
      class SlotElement extends HTMLElement {
        constructor() {
          super();
          const shadow = this.attachShadow({ mode: 'open' });
          const slot = document.createElement('slot');
          shadow.appendChild(slot);
        }
      }
      defineOnce('test-slot-element', SlotElement);

      const container = await fixture<HTMLDivElement>(html`
        <div>
          <test-slot-element>
            <button id="slotted-btn">Slotted Button</button>
          </test-slot-element>
        </div>
      `);

      const button = container.querySelector(
        '#slotted-btn'
      ) as HTMLButtonElement;
      button.focus();

      const deepActive = getDeepActiveElement();
      expect(deepActive).to.equal(button);
    });
  });

  describe('tryFocus', function () {
    it('should successfully focus a focusable element', async () => {
      const el = await fixture<HTMLButtonElement>(html`<button>Click</button>`);
      const result = tryFocus(el);
      expect(result).to.be.true;
      expect(document.activeElement).to.equal(el);
    });

    it('should return false for null element', async () => {
      const result = tryFocus(null);
      expect(result).to.be.false;
    });

    it('should return false for undefined element', async () => {
      const result = tryFocus(undefined);
      expect(result).to.be.false;
    });

    it('should return false for non-HTMLElement', async () => {
      const el = document.createTextNode('text');
      const result = tryFocus(el as any);
      expect(result).to.be.false;
    });

    it('should return false for invisible element', async () => {
      const el = await fixture<HTMLButtonElement>(
        html`<button style="display: none;">Hidden</button>`
      );
      const result = tryFocus(el);
      expect(result).to.be.false;
    });

    it('should return false for disabled element', async () => {
      const el = await fixture<HTMLButtonElement>(
        html`<button disabled>Disabled</button>`
      );
      const result = tryFocus(el);
      expect(result).to.be.false;
    });

    it('should return false for non-focusable element', async () => {
      const el = await fixture<HTMLDivElement>(html`<div>Not focusable</div>`);
      const result = tryFocus(el);
      expect(result).to.be.false;
    });

    it('should focus element with tabindex=0', async () => {
      const el = await fixture<HTMLDivElement>(
        html`<div tabindex="0">Focusable</div>`
      );
      const result = tryFocus(el);
      expect(result).to.be.true;
      expect(document.activeElement).to.equal(el);
    });

    it('should respect exceptions for invisible elements', async () => {
      // `disabled` doesn't stop a div with tabindex from taking focus, but
      // the visibility check counts it as hidden unless an exception matches.
      const el = await fixture<HTMLDivElement>(
        html`<div tabindex="0" disabled data-keep>Kept</div>`
      );
      expect(tryFocus(el), 'hidden without the exception').to.be.false;

      expect(tryFocus(el, ['[data-keep]'])).to.be.true;
      expect(document.activeElement).to.equal(el);
    });

    it('should handle multiple focusable elements', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <button id="btn1">Button 1</button>
          <button id="btn2">Button 2</button>
        </div>
      `);
      const btn1 = container.querySelector('#btn1') as HTMLButtonElement;
      const btn2 = container.querySelector('#btn2') as HTMLButtonElement;

      const result1 = tryFocus(btn1);
      expect(result1).to.be.true;
      expect(document.activeElement).to.equal(btn1);

      const result2 = tryFocus(btn2);
      expect(result2).to.be.true;
      expect(document.activeElement).to.equal(btn2);
    });

    it('should not call focus() if element already has focus', async () => {
      const el = await fixture<HTMLButtonElement>(html`<button>Click</button>`);

      // Focus the element first
      el.focus();
      expect(document.activeElement).to.equal(el);

      // Track if focus was called again
      let focusCalled = false;
      const originalFocus = el.focus.bind(el);
      el.focus = function () {
        focusCalled = true;
        originalFocus();
      };

      // Try to focus again - should not call focus()
      const result = tryFocus(el);
      expect(result).to.be.true;
      expect(focusCalled).to.be.false;

      // Restore original focus method
      el.focus = originalFocus;
    });

    it('should work with shadow DOM elements', async () => {
      // Create a custom element with shadow DOM
      class FocusTestElement extends HTMLElement {
        constructor() {
          super();
          const shadow = this.attachShadow({ mode: 'open' });
          const button = document.createElement('button');
          button.textContent = 'Shadow Button';
          button.id = 'shadow-focus-btn';
          shadow.appendChild(button);
        }
      }
      defineOnce('focus-test-element', FocusTestElement);

      const container = await fixture<HTMLDivElement>(html`
        <div>
          <focus-test-element></focus-test-element>
        </div>
      `);

      const testElement = container.querySelector(
        'focus-test-element'
      ) as FocusTestElement;
      const shadowButton = testElement.shadowRoot?.querySelector(
        '#shadow-focus-btn'
      ) as HTMLButtonElement;

      const result = tryFocus(shadowButton);
      expect(result).to.be.true;

      // Verify using getDeepActiveElement
      const deepActive = getDeepActiveElement();
      expect(deepActive).to.equal(shadowButton);
    });

    it('should return true when element contains the focused element (delegatesFocus)', async () => {
      // Create a custom element with delegatesFocus
      class DelegateElement extends HTMLElement {
        constructor() {
          super();
          const shadow = this.attachShadow({
            mode: 'open',
            delegatesFocus: true,
          });
          const input = document.createElement('input');
          input.type = 'text';
          input.id = 'delegate-input';
          shadow.appendChild(input);
        }
      }
      defineOnce('delegate-focus-element', DelegateElement);

      const container = await fixture<HTMLDivElement>(html`
        <div>
          <delegate-focus-element></delegate-focus-element>
        </div>
      `);

      const delegateElement = container.querySelector(
        'delegate-focus-element'
      ) as DelegateElement;

      // When we focus the custom element, it should delegate to the input
      const result = tryFocus(delegateElement);
      expect(result).to.be.true;

      // The deep active element should be the input inside
      const deepActive = getDeepActiveElement();
      const input =
        delegateElement.shadowRoot?.querySelector('#delegate-input');
      expect(deepActive).to.equal(input);
    });

    it('should focus the trigger of a Carbon overflow menu', async () => {
      const menu = await fixture<
        HTMLElement & { updateComplete: Promise<unknown> }
      >(
        html`<cds-overflow-menu>
          <span slot="tooltip-content">Options</span>
          <cds-overflow-menu-body>
            <cds-overflow-menu-item>Settings</cds-overflow-menu-item>
          </cds-overflow-menu-body>
        </cds-overflow-menu>`
      );
      await menu.updateComplete;

      expect(tryFocus(menu)).to.be.true;
      expect(getDeepActiveElement()).to.equal(
        menu.shadowRoot!.querySelector('button')
      );
    });
  });

  describe('walkComposedTree', function () {
    it('should traverse all nodes in a simple tree', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <span>Text 1</span>
          <span>Text 2</span>
        </div>
      `);

      const nodes: Node[] = [];
      for (const node of walkComposedTree(container)) {
        nodes.push(node);
      }

      // With no shadow roots, a TreeWalker over every node type gives the
      // same document-order list.
      const expected: Node[] = [];
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_ALL);
      for (
        let node: Node | null = walker.root;
        node;
        node = walker.nextNode()
      ) {
        expected.push(node);
      }
      expect(expected.some((node) => node.nodeType === Node.TEXT_NODE)).to.be
        .true;
      expect(nodes).to.have.ordered.members(expected);
    });

    it('should filter nodes based on filter function', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <button>Button</button>
          <span>Span</span>
          <button>Button 2</button>
        </div>
      `);

      const buttons: Node[] = [];
      for (const node of walkComposedTree(
        container,
        0,
        (node) =>
          node instanceof HTMLElement && node.tagName.toLowerCase() === 'button'
      )) {
        buttons.push(node);
      }

      expect(buttons.length).to.equal(2);
    });

    it('should skip nodes based on skipNode function', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <div class="skip">
            <button>Skipped Button</button>
          </div>
          <button>Visible Button</button>
        </div>
      `);

      const nodes: Node[] = [];
      for (const node of walkComposedTree(
        container,
        0,
        () => true,
        (node) => node instanceof HTMLElement && node.classList.contains('skip')
      )) {
        nodes.push(node);
      }

      // Should not include the .skip div or its children
      const hasSkippedButton = nodes.some(
        (node) =>
          node instanceof HTMLElement && node.textContent === 'Skipped Button'
      );
      expect(hasSkippedButton).to.be.false;
    });

    it('should handle empty container', async () => {
      const container = await fixture<HTMLDivElement>(html`<div></div>`);

      const nodes: Node[] = [];
      for (const node of walkComposedTree(container)) {
        nodes.push(node);
      }

      expect(nodes.length).to.equal(1);
      expect(nodes[0]).to.equal(container);
    });

    it('should filter by node type', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <span>Text</span>
        </div>
      `);

      const elementNodes: Node[] = [];
      for (const node of walkComposedTree(container, Node.ELEMENT_NODE)) {
        elementNodes.push(node);
      }

      // The element nodes only, in order: the text nodes are left out.
      expect(elementNodes).to.have.ordered.members([
        container,
        container.querySelector('span'),
      ]);
      elementNodes.forEach((node) => {
        expect(node.nodeType).to.equal(Node.ELEMENT_NODE);
      });
    });
  });

  describe('getFirstAndLastFocusableChildren', function () {
    it('should return first and last focusable children', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <button id="first">First</button>
          <button id="middle">Middle</button>
          <button id="last">Last</button>
        </div>
      `);

      const walker = walkComposedTree(
        container,
        0,
        (node) => node instanceof HTMLElement && isFocusable(node)
      ) as IterableIterator<HTMLElement>;

      const [first, last] = getFirstAndLastFocusableChildren(walker);

      expect(first).to.not.be.null;
      expect(last).to.not.be.null;
      expect(first?.id).to.equal('first');
      expect(last?.id).to.equal('last');
    });

    it('should return same element when only one focusable child', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <button id="only">Only Button</button>
        </div>
      `);

      const walker = walkComposedTree(
        container,
        0,
        (node) => node instanceof HTMLElement && isFocusable(node)
      ) as IterableIterator<HTMLElement>;

      const [first, last] = getFirstAndLastFocusableChildren(walker);

      expect(first).to.not.be.null;
      expect(last).to.not.be.null;
      expect(first).to.equal(last);
      expect(first?.id).to.equal('only');
    });

    it('should return null for both when no focusable children', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <span>Not focusable</span>
          <div>Also not focusable</div>
        </div>
      `);

      const walker = walkComposedTree(
        container,
        0,
        (node) => node instanceof HTMLElement && isFocusable(node)
      ) as IterableIterator<HTMLElement>;

      const [first, last] = getFirstAndLastFocusableChildren(walker);

      expect(first).to.be.null;
      expect(last).to.be.null;
    });

    it('should handle mixed focusable and non-focusable elements', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <span>Not focusable</span>
          <button id="first">First Button</button>
          <div>Not focusable</div>
          <input id="middle" type="text" />
          <span>Not focusable</span>
          <a id="last" href="#test">Link</a>
        </div>
      `);

      const walker = walkComposedTree(
        container,
        0,
        (node) => node instanceof HTMLElement && isFocusable(node)
      ) as IterableIterator<HTMLElement>;

      const [first, last] = getFirstAndLastFocusableChildren(walker);

      expect(first).to.not.be.null;
      expect(last).to.not.be.null;
      expect(first?.id).to.equal('first');
      expect(last?.id).to.equal('last');
    });

    it('should skip disabled elements', async () => {
      const container = await fixture<HTMLDivElement>(html`
        <div>
          <button id="first">First</button>
          <button disabled>Disabled</button>
          <button id="last">Last</button>
        </div>
      `);

      const walker = walkComposedTree(
        container,
        0,
        (node) => node instanceof HTMLElement && isFocusable(node)
      ) as IterableIterator<HTMLElement>;

      const [first, last] = getFirstAndLastFocusableChildren(walker);

      expect(first).to.not.be.null;
      expect(last).to.not.be.null;
      expect(first?.id).to.equal('first');
      expect(last?.id).to.equal('last');
    });
  });

  describe('focusElementAfterRepaint', function () {
    it('should focus the matching element after paint', async function () {
      const root = await fixture(html`
        <div>
          <button id="other">Other</button>
          <button id="target">Target</button>
        </div>
      `);
      (root.querySelector('#other') as HTMLElement).focus();
      expect(document.activeElement?.id).to.equal('other');

      focusElementAfterRepaint(root, '#target');
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      expect(document.activeElement?.id).to.equal('target');
    });

    it('should leave focus unchanged when selector matches nothing', async function () {
      const root = await fixture(
        html`<div><button id="stay">Stay</button></div>`
      );
      (root.querySelector('#stay') as HTMLElement).focus();

      focusElementAfterRepaint(root, '#nope');
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      expect(document.activeElement?.id).to.equal('stay');
    });
  });
});
