/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import {
  resetMouse,
  sendKeys,
  sendMouse,
} from '../../../__tests__/browser/input.js';
import '../index.js';
import CdsAiChatHeader from '../src/chat-header.js';
import type CDSAIChatToolbar from '../../toolbar/src/toolbar.js';
import {
  composedContains,
  getDeepActiveElement,
} from '../../../globals/utils/focus-utils.js';

// Mock icon objects for testing
const Close = { name: 'close', size: 16 };
const Restart = { name: 'restart', size: 16 };

async function clickMenuItem(item: HTMLElement) {
  const { x, y, width, height } = item.getBoundingClientRect();
  await sendMouse({
    type: 'click',
    position: [Math.round(x + width / 2), Math.round(y + height / 2)],
  });
}

describe('cds-aichat-chat-header', function () {
  // ========== Basic Rendering Tests ==========
  describe('Basic Rendering', () => {
    it('should render with minimum attributes', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      expect(el).to.be.instanceOf(CdsAiChatHeader);
      expect(el.shadowRoot).to.exist;
    });

    it('should have default property values', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      expect(el.headerTitle).to.equal('');
      expect(el.headerName).to.equal('');
      expect(el.actions).to.deep.equal([]);
      expect(el.overflow).to.be.false;
      expect(el.navigationType).to.equal('none');
      expect(el.navigationBackLabel).to.equal('');
      expect(el.navigationOverflowLabel).to.equal('');
    });

    it('should render toolbar component', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
    });
  });

  // ========== Property/Attribute Tests ==========
  describe('Properties and Attributes', () => {
    it('updates menu and toolbar alignment through the public isRTL property', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header
          navigation-type="overflow"
          navigation-overflow-label="More"
          .navigationOverflowItems=${[{ text: 'Choice', onClick() {} }]}>
        </cds-aichat-chat-header>
      `);
      for (const isRTL of [true, false]) {
        el.isRTL = isRTL;
        await el.updateComplete;
        expect(
          el
            .shadowRoot!.querySelector('cds-overflow-menu')!
            .getAttribute('align')
        ).to.equal(isRTL ? 'left' : 'right');
        const toolbar = el.shadowRoot!.querySelector(
          'cds-aichat-toolbar'
        ) as HTMLElement & { isRTL: boolean };
        expect(toolbar.isRTL).to.equal(isRTL);
      }
    });

    it('should set headerTitle property', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-title="title"></cds-aichat-chat-header>`
      );
      expect(el.headerTitle).to.equal('title');
    });

    it('should set headerName property', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-name="name"></cds-aichat-chat-header>`
      );
      expect(el.headerName).to.equal('name');
    });

    it('should set overflow attribute', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header overflow></cds-aichat-chat-header>`
      );
      expect(el.overflow).to.be.true;
      expect(el.hasAttribute('overflow')).to.be.true;
    });

    it('should set navigationType property', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="back"></cds-aichat-chat-header>`
      );
      expect(el.navigationType).to.equal('back');
    });

    it('should set navigationBackLabel property', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-back-label="Back"></cds-aichat-chat-header>`
      );
      expect(el.navigationBackLabel).to.equal('Back');
    });

    it('should set navigationOverflowLabel property', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-overflow-label="Menu"></cds-aichat-chat-header>`
      );
      expect(el.navigationOverflowLabel).to.equal('Menu');
    });
  });

  // ========== Title Rendering Tests ==========
  describe('Title Rendering', () => {
    it('should render title when headerTitle is set', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-title="title"></cds-aichat-chat-header>`
      );
      await el.updateComplete;
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      // Title is rendered inside toolbar's shadow root via titleText property
      const truncatedText = toolbar!.shadowRoot!.querySelector(
        'cds-aichat-truncated-text'
      );
      expect(truncatedText).to.exist;
      expect(truncatedText!.textContent).to.include('title');
    });

    it('should render both title and name when both are set', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-title="title"
          header-name="name"></cds-aichat-chat-header>`
      );
      await el.updateComplete;
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      // Both title and name are rendered inside toolbar's shadow root
      const truncatedText = toolbar!.shadowRoot!.querySelector(
        'cds-aichat-truncated-text'
      );
      expect(truncatedText).to.exist;
      expect(truncatedText!.textContent).to.include('title');
      expect(truncatedText!.textContent).to.include('name');
    });

    it('should apply correct CSS classes to title elements', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-title="title"
          header-name="name"></cds-aichat-chat-header>`
      );
      await el.updateComplete;
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      // Wait for toolbar to update
      if (toolbar && typeof (toolbar as any).updateComplete !== 'undefined') {
        await (toolbar as any).updateComplete;
      }
      // The toolbar renders title/name with its own structure inside truncated-text
      const truncatedText = toolbar!.shadowRoot!.querySelector(
        'cds-aichat-truncated-text'
      );
      expect(truncatedText).to.exist;
      // Verify both title and name are rendered in the toolbar
      const toolbarContent = toolbar!.shadowRoot!.textContent;
      expect(toolbarContent).to.include('title');
      expect(toolbarContent).to.include('name');
    });
  });

  // ========== Actions Tests ==========
  describe('Actions', () => {
    it('should pass actions to toolbar', async () => {
      const actions = [
        {
          renderIcon: Restart,
          iconDescription: 'Restart',
          onClick: () => {},
        },
      ];
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header .actions=${actions}></cds-aichat-chat-header>
      `);
      const toolbar =
        el.shadowRoot!.querySelector<CDSAIChatToolbar>('cds-aichat-toolbar')!;
      await toolbar.updateComplete;

      expect(toolbar.actions).to.deep.equal(actions);
      expect(
        toolbar.shadowRoot!.querySelectorAll('cds-icon-button')
      ).to.have.length(1);
    });

    it('should handle empty actions array', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header .actions=${[]}></cds-aichat-chat-header>
      `);
      expect(el.actions).to.deep.equal([]);
    });

    it('should pass overflow property to toolbar', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header overflow></cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      expect(toolbar!.hasAttribute('overflow')).to.be.true;
    });
  });

  // ========== Navigation Tests ==========
  describe('Navigation', () => {
    it('should not render navigation when navigationType is none', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="none"></cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar')!;
      const navChildren = Array.from(
        toolbar.querySelectorAll(':scope > [slot="navigation"]')
      );
      expect(navChildren.every((child) => child.tagName === 'SLOT')).to.be.true;
    });

    it('should render back button when navigationType is back', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="back"
          navigation-back-label="Back"
          .navigationBackIcon=${{ name: 'arrow--left', size: 16 }}></cds-aichat-chat-header>`
      );
      await el.updateComplete;
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      // The back button is rendered inside a div with slot="navigation"
      const navDiv = toolbar!.querySelector('div[slot="navigation"]');
      expect(navDiv).to.exist;
      const backButton = navDiv!.querySelector('cds-icon-button');
      expect(backButton).to.exist;
    });

    it('should call navigationBackOnClick when back button is clicked', async () => {
      let clicked = false;
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header
          navigation-type="back"
          .navigationBackIcon=${{ name: 'arrow--left', size: 16 }}
          .navigationBackOnClick=${() => {
            clicked = true;
          }}></cds-aichat-chat-header>
      `);
      await el.updateComplete;
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      const navDiv = toolbar!.querySelector('div[slot="navigation"]');
      expect(navDiv).to.exist;
      const backButton = navDiv!.querySelector('cds-icon-button');
      expect(backButton).to.exist;
      (backButton as HTMLElement).click();
      await el.updateComplete;
      expect(clicked).to.be.true;
    });

    it('should render overflow menu when navigationType is overflow', async () => {
      const items = [
        { text: 'Settings', onClick: () => {} },
        { text: 'Help', onClick: () => {} },
      ];
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header
          navigation-type="overflow"
          .navigationOverflowItems=${items}></cds-aichat-chat-header>
      `);
      const navSlot = el.shadowRoot!.querySelector('[slot="navigation"]');
      expect(navSlot).to.exist;
      const overflowMenu = navSlot!.querySelector('cds-overflow-menu');
      expect(overflowMenu).to.exist;
    });

    it('composes the overflow menu the way the v12 structure expects', async () => {
      const items = [
        { text: 'Settings', onClick: () => {} },
        { text: 'Delete', danger: true, divider: true, onClick: () => {} },
      ];
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header
          navigation-type="overflow"
          .navigationOverflowItems=${items}></cds-aichat-chat-header>
      `);
      const overflowMenu = el.shadowRoot!.querySelector(
        'cds-overflow-menu'
      ) as HTMLElement;

      // In Carbon v12 the menu only opens off a direct `cds-menu` child.
      // Anything else leaves it dead and only warns in development.
      const menu = overflowMenu.querySelector(':scope > cds-menu');
      expect(menu, 'cds-menu must be a direct child of cds-overflow-menu').to
        .exist;
      expect(overflowMenu.querySelector('cds-overflow-menu-body')).to.not.exist;

      // `menu-alignment` is logical: Floating UI mirrors start/end against the
      // computed direction, so this is a constant, not an isRTL ternary. The
      // nav trigger sits at the inline-start end of the header.
      expect(overflowMenu.getAttribute('menu-alignment')).to.equal(
        'bottom-start'
      );

      const menuItems = Array.from(menu!.querySelectorAll('cds-menu-item'));
      expect(menuItems.map((item) => item.getAttribute('label'))).to.deep.equal(
        ['Settings', 'Delete']
      );
      expect(menuItems[1].getAttribute('kind')).to.equal('danger');
      expect(menu!.querySelector('cds-menu-item-divider')).to.exist;
    });

    it('opens navigation, skips disabled items, wraps focus and activates with the keyboard', async () => {
      const originalWarn = console.warn;
      const menuWarnings: string[] = [];
      console.warn = (...args: unknown[]) => {
        const message = args.map(String).join(' ');
        if (message.includes('expects a direct')) {
          menuWarnings.push(message);
        }
        originalWarn.apply(console, args);
      };
      try {
        let activations = 0;
        const el = await fixture<CdsAiChatHeader>(html`
          <cds-aichat-chat-header
            navigation-type="overflow"
            navigation-overflow-label="Navigation"
            .navigationOverflowItems=${[
              {
                text: 'First',
                onClick: () => {
                  activations += 1;
                },
              },
              {
                text: 'Disabled',
                disabled: true,
                onClick: () => {
                  activations += 1;
                },
              },
              { text: 'Last', danger: true, divider: true },
            ]}></cds-aichat-chat-header>
        `);
        const overflowMenu = el.shadowRoot!.querySelector(
          'cds-overflow-menu'
        ) as HTMLElement & {
          updateComplete: Promise<boolean>;
        };

        const menu = overflowMenu.querySelector(
          ':scope > cds-menu'
        ) as HTMLElement & {
          open: boolean;
        };
        expect(customElements.get('cds-menu')).to.exist;
        expect(customElements.get('cds-menu-item')).to.exist;
        await overflowMenu.updateComplete;
        const trigger = overflowMenu.shadowRoot!.querySelector('button')!;
        trigger.click();
        await waitUntil(() => {
          const surface =
            menu.shadowRoot?.querySelector<HTMLElement>('[role="menu"]');
          return (
            !!surface &&
            menu.open &&
            getComputedStyle(surface).visibility === 'visible' &&
            getComputedStyle(surface).display !== 'none' &&
            surface.getBoundingClientRect().height > 0
          );
        });
        const items = Array.from(
          menu.querySelectorAll<HTMLElement>('cds-menu-item:not([disabled])')
        );
        expect(items.length).to.be.greaterThan(1);
        await waitUntil(() => items[0].matches(':focus'));
        await sendKeys({ press: 'ArrowUp' });
        await waitUntil(() => items[items.length - 1].matches(':focus'));
        await sendKeys({ press: 'ArrowDown' });
        await waitUntil(() => items[0].matches(':focus'));
        await sendKeys({ press: 'ArrowDown' });
        await waitUntil(() => items[1].matches(':focus'));
        await sendKeys({ press: 'Escape' });
        await waitUntil(() => !menu.open && trigger.matches(':focus'));
        for (const activation of ['Enter', 'Space']) {
          trigger.click();
          await waitUntil(() => menu.open && items[0].matches(':focus'));
          await sendKeys({ press: activation });
          await waitUntil(() => !menu.open && trigger.matches(':focus'));
        }
        expect(activations).to.equal(2);
        trigger.click();
        await waitUntil(() => menu.open && items[0].matches(':focus'));
        const disabled = menu.querySelector<HTMLElement>(
          'cds-menu-item[disabled]'
        )!;
        await clickMenuItem(disabled);
        await overflowMenu.updateComplete;
        expect(activations).to.equal(2);
        expect(menu.open).to.be.true;
        expect(overflowMenu.hasAttribute('open')).to.be.true;
        await clickMenuItem(items[0]);
        await waitUntil(() => !menu.open && trigger.matches(':focus'));
        expect(activations).to.equal(3);
        await resetMouse();
        const icon = items[0].shadowRoot!.querySelector(
          '.cds--menu-item__icon'
        )!;
        expect(getComputedStyle(icon).display).to.equal('none');
        expect(
          menuWarnings,
          'Carbon must accept the menu composition'
        ).to.deep.equal([]);
      } finally {
        console.warn = originalWarn;
      }
    });

    it('keeps the same logical menu alignment in RTL', async () => {
      // `menu-alignment` is a logical API -- Floating UI mirrors start/end
      // against the computed direction. A hand-rolled isRTL ternary here would
      // double-flip and throw the menu off the panel edge, which is exactly
      // what this asserts cannot come back.
      const previousDir = document.documentElement.dir;
      document.documentElement.dir = 'rtl';
      try {
        const el = await fixture<CdsAiChatHeader>(html`
          <cds-aichat-chat-header
            navigation-type="overflow"
            .navigationOverflowItems=${[{ text: 'Settings', onClick: () => {} }]}></cds-aichat-chat-header>
        `);
        await el.updateComplete;

        const overflowMenu = el.shadowRoot!.querySelector(
          'cds-overflow-menu'
        ) as HTMLElement;
        expect(overflowMenu.getAttribute('menu-alignment')).to.equal(
          'bottom-start'
        );
      } finally {
        document.documentElement.dir = previousDir;
      }
    });

    it('should align the navigation overflow trigger for LTR and RTL', async () => {
      const items = [{ text: 'Settings', onClick: () => {} }];
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header
          navigation-type="overflow"
          .navigationOverflowItems=${items}></cds-aichat-chat-header>
      `);
      const getMenu = () =>
        el.shadowRoot!.querySelector('[slot="navigation"] cds-overflow-menu')!;
      expect(getMenu().getAttribute('align')).to.equal('right');

      document.documentElement.dir = 'rtl';
      try {
        el.requestUpdate();
        await el.updateComplete;
        expect(getMenu().getAttribute('align')).to.equal('left');
      } finally {
        document.documentElement.removeAttribute('dir');
      }
    });

    it('should keep navigation-type over a slotted navigation', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="back"
          .navigationBackIcon=${{ name: 'arrow--left', size: 16 }}>
          <div slot="navigation" id="custom-nav">Custom Navigation</div>
        </cds-aichat-chat-header>`
      );
      const customNav = el.querySelector<HTMLElement>('#custom-nav')!;
      const backButton = el.shadowRoot!.querySelector(
        'div[slot="navigation"] cds-icon-button'
      );

      expect(customNav.assignedSlot === null).to.be.true;
      expect(backButton !== null).to.be.true;
    });
  });

  // ========== Slot Tests ==========
  describe('Slots', () => {
    // Waits for the toolbar, then returns the header slot for a name and the
    // toolbar slot it forwards to.
    async function waitForRenderedSlots(el: CdsAiChatHeader, name: string) {
      const toolbar =
        el.shadowRoot!.querySelector<CDSAIChatToolbar>('cds-aichat-toolbar')!;
      await toolbar.updateComplete;
      return {
        headerSlot: el.shadowRoot!.querySelector(`slot[name="${name}"]`),
        toolbarSlot: toolbar.shadowRoot!.querySelector<HTMLSlotElement>(
          `slot[name="${name}"]`
        )!,
      };
    }

    it('should support decorator slot', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="decorator" id="decorator-content">Decorator</div>
        </cds-aichat-chat-header>`
      );
      const decorator = el.querySelector('#decorator-content')!;
      const { headerSlot, toolbarSlot } = await waitForRenderedSlots(
        el,
        'decorator'
      );

      expect(decorator.assignedSlot).to.equal(headerSlot);
      expect(toolbarSlot.assignedElements({ flatten: true })).to.deep.equal([
        decorator,
      ]);
    });

    it('should support fixed-actions slot', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="fixed-actions" id="fixed-actions-content">
            Fixed Actions
          </div>
        </cds-aichat-chat-header>`
      );
      const fixedActions = el.querySelector('#fixed-actions-content')!;
      const { headerSlot, toolbarSlot } = await waitForRenderedSlots(
        el,
        'fixed-actions'
      );

      expect(fixedActions.assignedSlot).to.equal(headerSlot);
      expect(toolbarSlot.assignedElements({ flatten: true })).to.deep.equal([
        fixedActions,
      ]);
    });

    it('should render a slotted title in the toolbar when no title property is set', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="title" id="custom-title">Custom Title</div>
        </cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar')!;
      const title = el.querySelector<HTMLElement>('#custom-title')!;

      const toolbarSlot =
        toolbar.shadowRoot!.querySelector('slot[name="title"]');
      expect(title.assignedSlot?.assignedSlot === toolbarSlot).to.be.true;
      expect(title.getBoundingClientRect().width).to.be.greaterThan(0);
    });

    it('should keep header-title over a slotted title', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header header-title="Default Title">
          <div slot="title" id="custom-title">Custom Title</div>
        </cds-aichat-chat-header>`
      );
      const title = el.querySelector<HTMLElement>('#custom-title')!;

      expect(title.assignedSlot === null).to.be.true;
    });

    it('should render a slotted navigation when navigation-type is not set', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="navigation" id="custom-nav">Custom Navigation</div>
        </cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar')!;
      const nav = el.querySelector<HTMLElement>('#custom-nav')!;

      const toolbarSlot = toolbar.shadowRoot!.querySelector(
        'slot[name="navigation"]'
      );
      expect(nav.assignedSlot?.assignedSlot === toolbarSlot).to.be.true;
      expect(nav.getBoundingClientRect().width).to.be.greaterThan(0);
    });

    it('should pass all slots to toolbar', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="navigation">Nav</div>
          <div slot="title">Title</div>
          <div slot="decorator">Decorator</div>
          <div slot="fixed-actions">Fixed</div>
        </cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
    });
  });

  // ========== Focus Management Tests ==========
  describe('Focus Management', () => {
    it('should have requestFocus method', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      expect(el.requestFocus).to.be.a('function');
    });

    it('should return false when no focusable elements exist', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      const result = el.requestFocus();
      expect(result).to.be.false;
    });

    it('should focus navigation element when available', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="back"
          .navigationBackIcon=${{ name: 'arrow--left', size: 16 }}></cds-aichat-chat-header>`
      );
      await el.updateComplete;

      // Wait for toolbar and its children to be fully rendered
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      if (toolbar && typeof (toolbar as any).updateComplete !== 'undefined') {
        await (toolbar as any).updateComplete;
      }

      // Wait for icon button to be fully initialized
      const navDiv = toolbar!.querySelector('div[slot="navigation"]');
      const backButton = navDiv?.querySelector('cds-icon-button');
      if (
        backButton &&
        typeof (backButton as any).updateComplete !== 'undefined'
      ) {
        await (backButton as any).updateComplete;
      }

      // Additional wait for Carbon components to be fully ready
      await new Promise((resolve) => setTimeout(resolve, 100));

      const result = el.requestFocus();
      expect(result).to.be.true;
      expect(getDeepActiveElement()).to.equal(
        backButton!.shadowRoot!.querySelector('button')
      );
    });

    async function renderedControls(
      el: CdsAiChatHeader,
      navigationSelector = 'cds-icon-button'
    ) {
      await el.updateComplete;
      const toolbar = el.shadowRoot!.querySelector<any>('cds-aichat-toolbar');
      await toolbar.updateComplete;
      const navigation = toolbar.querySelector(
        `div[slot="navigation"] ${navigationSelector}`
      ) as HTMLElement & { updateComplete: Promise<unknown> };
      await navigation.updateComplete;
      // Carbon buttons finish their own setup after the first update.
      await new Promise((resolve) => setTimeout(resolve, 100));
      const action = toolbar.shadowRoot!.querySelector(
        'cds-icon-button:not([disabled])'
      ) as HTMLElement;
      let actionFocusCalls = 0;
      const focus = action.focus;
      action.focus = function (this: HTMLElement, options?: FocusOptions) {
        actionFocusCalls++;
        focus.call(this, options);
      };
      return { navigation, actionFocusCalls: () => actionFocusCalls };
    }

    it('stops at a back button that takes focus', async () => {
      const actions = [
        { renderIcon: Restart, iconDescription: 'Restart', onClick: () => {} },
      ];
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="back"
          .navigationBackIcon=${{ name: 'arrow--left', size: 16 }}
          .actions=${actions}></cds-aichat-chat-header>`
      );
      const { navigation, actionFocusCalls } = await renderedControls(el);

      expect(el.requestFocus()).to.be.true;
      expect(composedContains(navigation, getDeepActiveElement())).to.be.true;
      expect(actionFocusCalls()).to.equal(0);
    });

    it('stops at an overflow navigation trigger that takes focus', async () => {
      const actions = [
        { renderIcon: Restart, iconDescription: 'Restart', onClick: () => {} },
      ];
      const items = [{ text: 'Settings', onClick: () => {} }];
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="overflow"
          navigation-overflow-label="Options"
          .navigationOverflowItems=${items}
          .actions=${actions}></cds-aichat-chat-header>`
      );
      const { navigation, actionFocusCalls } = await renderedControls(
        el,
        'cds-overflow-menu'
      );

      expect(el.requestFocus()).to.be.true;
      expect(getDeepActiveElement()).to.equal(
        navigation.shadowRoot!.querySelector('button')
      );
      expect(actionFocusCalls()).to.equal(0);
    });

    it('should focus first action when navigation not available', async () => {
      const actions = [
        {
          renderIcon: Restart,
          iconDescription: 'Restart',
          onClick: () => {},
        },
      ];
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header .actions=${actions}></cds-aichat-chat-header>
      `);
      await el.updateComplete;
      const toolbar =
        el.shadowRoot!.querySelector<CDSAIChatToolbar>('cds-aichat-toolbar')!;
      await toolbar.updateComplete;
      const action = toolbar.shadowRoot!.querySelector(
        'cds-icon-button:not([disabled])'
      ) as HTMLElement;
      await waitUntil(
        () => action.shadowRoot?.querySelector('button'),
        'the first action renders its inner button'
      );

      expect(el.requestFocus()).to.be.true;
      expect(composedContains(action, getDeepActiveElement())).to.be.true;
    });

    it('should focus a button slotted into navigation', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <div slot="navigation">
            <button type="button">Back</button>
          </div>
        </cds-aichat-chat-header>
      `);
      const button = el.querySelector('div[slot="navigation"] button');

      expect(el.requestFocus()).to.be.true;
      expect(document.activeElement).to.equal(button);
    });

    it('should focus a cds-button slotted directly into fixed-actions', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <cds-button slot="fixed-actions" kind="ghost">Close</cds-button>
        </cds-aichat-chat-header>
      `);
      const button = el.querySelector<
        HTMLElement & { updateComplete: Promise<unknown> }
      >('cds-button[slot="fixed-actions"]')!;
      await button.updateComplete;

      expect(el.requestFocus()).to.be.true;
      expect(document.activeElement).to.equal(button);
    });

    it('should focus a native button slotted directly into fixed-actions', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <button slot="fixed-actions" type="button">Close</button>
        </cds-aichat-chat-header>
      `);
      const button = el.querySelector('button[slot="fixed-actions"]');

      expect(el.requestFocus()).to.be.true;
      expect(document.activeElement).to.equal(button);
    });

    it('should focus a cds-icon-button slotted directly into fixed-actions', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <cds-icon-button slot="fixed-actions" kind="ghost">
            <svg slot="icon"><path d="M0 0h24v24H0z" fill="none" /></svg>
          </cds-icon-button>
        </cds-aichat-chat-header>
      `);
      const iconButton = el.querySelector<
        HTMLElement & { updateComplete: Promise<unknown> }
      >('cds-icon-button[slot="fixed-actions"]')!;
      await iconButton.updateComplete;

      expect(el.requestFocus()).to.be.true;
      expect(document.activeElement).to.equal(iconButton);
    });

    it('should still focus a button wrapped in a fixed-actions container', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <div slot="fixed-actions">
            <button type="button">Close</button>
          </div>
        </cds-aichat-chat-header>
      `);
      const button = el.querySelector('div[slot="fixed-actions"] button');

      expect(el.requestFocus()).to.be.true;
      expect(document.activeElement).to.equal(button);
    });

    it('should fall back to focusable content no other strategy targets', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <a slot="decorator" href="#about">About</a>
        </cds-aichat-chat-header>
      `);
      const link = el.querySelector('a[slot="decorator"]');

      expect(el.requestFocus()).to.be.true;
      expect(document.activeElement).to.equal(link);
    });

    it('should skip content under an aria-hidden ancestor in the fallback', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header>
          <div slot="decorator" aria-hidden="true">
            <a href="#about">About</a>
          </div>
        </cds-aichat-chat-header>
      `);
      const previous = document.activeElement;

      expect(el.requestFocus()).to.be.false;
      expect(document.activeElement === previous).to.be.true;
    });

    it('should return false when the fallback finds only non-focusable content', async () => {
      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header header-title="Title">
          <div slot="fixed-actions">
            <button type="button" disabled>Close</button>
          </div>
          <span slot="decorator">Label</span>
        </cds-aichat-chat-header>
      `);
      const previous = document.activeElement;

      expect(el.requestFocus()).to.be.false;
      expect(document.activeElement).to.equal(previous);
    });
  });

  // ========== Integration Tests ==========
  describe('Integration', () => {
    it('should work with all features enabled', async () => {
      const actions = [
        {
          renderIcon: Restart,
          iconDescription: 'Restart',
          onClick: () => {},
        },
      ];
      const fixedActions = [
        {
          renderIcon: Close,
          iconDescription: 'Close',
          onClick: () => {},
        },
      ];
      const overflowItems = [
        { text: 'Settings', onClick: () => {} },
        { text: 'Help', onClick: () => {} },
      ];

      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header
          header-title="title"
          header-name="name"
          navigation-type="overflow"
          .actions=${actions}
          .fixedActions=${fixedActions}
          .navigationOverflowItems=${overflowItems}
          overflow></cds-aichat-chat-header>
      `);

      expect(el.headerTitle).to.equal('title');
      expect(el.headerName).to.equal('name');
      expect(el.navigationType).to.equal('overflow');
      expect(el.actions).to.deep.equal(actions);
      expect(el.overflow).to.be.true;

      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
    });

    it('should update when properties change', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-title="Initial Title"></cds-aichat-chat-header>`
      );
      expect(el.headerTitle).to.equal('Initial Title');

      el.headerTitle = 'Updated Title';
      await el.updateComplete;
      expect(el.headerTitle).to.equal('Updated Title');

      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
      // Wait for toolbar to update
      if (toolbar && typeof (toolbar as any).updateComplete !== 'undefined') {
        await (toolbar as any).updateComplete;
      }
      const truncatedText = toolbar!.shadowRoot!.querySelector(
        'cds-aichat-truncated-text'
      );
      expect(truncatedText).to.exist;
      expect(truncatedText!.textContent).to.include('Updated Title');
    });
  });

  // ========== CSS Custom Property Tests ==========
  describe('CSS custom properties', () => {
    it('should use --cds-aichat-border-radius as fallback for overflow menu corner when per-corner property is unset', async () => {
      // Note: WTR does not load the shipped stylesheet, so the pre-fix regression
      // (where :root defined --cds-aichat-border-radius-start-start: 0.5rem and
      // blocked the fallback entirely) cannot be reproduced here. This test guards
      // the SCSS fallback chain itself against future regressions.
      const items = [
        { text: 'Settings', onClick: () => {} },
        { text: 'Help', onClick: () => {} },
      ];

      // Container sets only --cds-aichat-border-radius
      const container = document.createElement('div');
      container.style.setProperty('--cds-aichat-border-radius', '12px');

      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          navigation-type="overflow"
          .navigationOverflowItems=${items}></cds-aichat-chat-header>`,
        { parentNode: container }
      );
      await el.updateComplete;

      const overflowWrapper = el.shadowRoot!.querySelector(
        '.cds-aichat-chat-header-overflow-wrapper'
      );
      expect(overflowWrapper, 'overflow wrapper should exist').to.exist;

      const overflowMenu = overflowWrapper!.querySelector('cds-overflow-menu');
      expect(overflowMenu, 'cds-overflow-menu should exist').to.exist;

      // --cds-aichat-border-radius-start-start is absent from the cascade, so
      // the fallback var(--cds-aichat-border-radius) = 12px applies:
      // calc(12px - 1px) = 11px
      expect(getComputedStyle(overflowMenu!).borderStartStartRadius).to.equal(
        '11px'
      );
    });
  });
});
