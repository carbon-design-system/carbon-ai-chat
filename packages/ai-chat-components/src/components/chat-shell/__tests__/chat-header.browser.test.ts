/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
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

// The title and navigation properties the header no longer takes.
const REMOVED_PROPERTIES = [
  'headerTitle',
  'headerName',
  'navigationType',
  'navigationBackIcon',
  'navigationBackLabel',
  'navigationBackOnClick',
  'navigationOverflowItems',
  'navigationOverflowLabel',
  'navigationOverflowIcon',
  'navigationOverflowOnClick',
];

/** The toolbar inside the header, once it has rendered. */
async function renderedToolbar(el: CdsAiChatHeader) {
  const toolbar =
    el.shadowRoot!.querySelector<CDSAIChatToolbar>('cds-aichat-toolbar')!;
  await toolbar.updateComplete;
  return toolbar;
}

/** The elements a toolbar slot shows, through the header's forwarding slot. */
function shownInToolbarSlot(toolbar: CDSAIChatToolbar, name: string) {
  return toolbar
    .shadowRoot!.querySelector<HTMLSlotElement>(`slot[name="${name}"]`)!
    .assignedElements({ flatten: true });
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
      expect(el.actions).to.deep.equal([]);
      expect(el.overflow).to.be.false;
    });

    it('should render toolbar component', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      const toolbar = el.shadowRoot!.querySelector('cds-aichat-toolbar');
      expect(toolbar).to.exist;
    });

    it('sets no test ID on its toolbar', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      const toolbar = await renderedToolbar(el);
      expect(toolbar.hasAttribute('data-testid')).to.be.false;
    });
  });

  // ========== Property/Attribute Tests ==========
  describe('Properties and Attributes', () => {
    it('updates toolbar alignment through the public isRTL property', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      for (const isRTL of [true, false]) {
        el.isRTL = isRTL;
        await el.updateComplete;
        const toolbar = el.shadowRoot!.querySelector(
          'cds-aichat-toolbar'
        ) as HTMLElement & { isRTL: boolean };
        expect(toolbar.isRTL).to.equal(isRTL);
      }
    });

    it('should set overflow attribute', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header overflow></cds-aichat-chat-header>`
      );
      expect(el.overflow).to.be.true;
      expect(el.hasAttribute('overflow')).to.be.true;
    });

    it('takes no title or navigation properties', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header></cds-aichat-chat-header>`
      );
      for (const name of REMOVED_PROPERTIES) {
        expect(name in el, name).to.be.false;
      }
    });

    it('renders nothing from the removed title and navigation attributes', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header
          header-title="Title"
          header-name="Name"
          navigation-type="back"
          navigation-back-label="Back"></cds-aichat-chat-header>`
      );
      const toolbar = await renderedToolbar(el);
      expect(shownInToolbarSlot(toolbar, 'title')).to.deep.equal([]);
      expect(shownInToolbarSlot(toolbar, 'navigation')).to.deep.equal([]);
      expect(el.shadowRoot!.textContent).to.not.include('Title');
      expect(toolbar.shadowRoot!.textContent).to.not.include('Title');
      expect(el.shadowRoot!.querySelector('cds-icon-button')).to.equal(null);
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

  // ========== Slot Tests ==========
  describe('Slots', () => {
    // Waits for the toolbar, then returns the header slot for a name and the
    // toolbar slot it forwards to.
    async function waitForRenderedSlots(el: CdsAiChatHeader, name: string) {
      const toolbar = await renderedToolbar(el);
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

    it('should render a slotted title in the toolbar', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="title" id="custom-title">Custom Title</div>
        </cds-aichat-chat-header>`
      );
      const title = el.querySelector<HTMLElement>('#custom-title')!;
      const { headerSlot, toolbarSlot } = await waitForRenderedSlots(
        el,
        'title'
      );

      expect(title.assignedSlot).to.equal(headerSlot);
      expect(toolbarSlot.assignedElements({ flatten: true })).to.deep.equal([
        title,
      ]);
      expect(title.getBoundingClientRect().width).to.be.greaterThan(0);
    });

    it('should render a slotted navigation in the toolbar', async () => {
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header>
          <div slot="navigation" id="custom-nav">Custom Navigation</div>
        </cds-aichat-chat-header>`
      );
      const nav = el.querySelector<HTMLElement>('#custom-nav')!;
      const { headerSlot, toolbarSlot } = await waitForRenderedSlots(
        el,
        'navigation'
      );

      expect(nav.assignedSlot).to.equal(headerSlot);
      expect(toolbarSlot.assignedElements({ flatten: true })).to.deep.equal([
        nav,
      ]);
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
      const toolbar = await renderedToolbar(el);
      for (const name of [
        'navigation',
        'title',
        'decorator',
        'fixed-actions',
      ]) {
        expect(shownInToolbarSlot(toolbar, name), name).to.deep.equal([
          el.querySelector(`[slot="${name}"]`),
        ]);
      }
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

    async function renderedControls(
      el: CdsAiChatHeader,
      navigationSelector = 'cds-icon-button'
    ) {
      await el.updateComplete;
      const toolbar = await renderedToolbar(el);
      const navigation = el.querySelector(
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

    it('stops at a slotted back button that takes focus', async () => {
      const actions = [
        { renderIcon: Restart, iconDescription: 'Restart', onClick: () => {} },
      ];
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header .actions=${actions}>
          <div slot="navigation">
            <cds-icon-button kind="ghost" size="md">
              <svg slot="icon"><path d="M0 0h16v16H0z" /></svg>
              <span slot="tooltip-content">Back</span>
            </cds-icon-button>
          </div>
        </cds-aichat-chat-header>`
      );
      const { navigation, actionFocusCalls } = await renderedControls(el);

      expect(el.requestFocus()).to.be.true;
      expect(getDeepActiveElement()).to.equal(
        navigation.shadowRoot!.querySelector('button')
      );
      expect(composedContains(navigation, getDeepActiveElement())).to.be.true;
      expect(actionFocusCalls()).to.equal(0);
    });

    it('stops at a slotted overflow navigation trigger that takes focus', async () => {
      const actions = [
        { renderIcon: Restart, iconDescription: 'Restart', onClick: () => {} },
      ];
      const el = await fixture<CdsAiChatHeader>(
        html`<cds-aichat-chat-header .actions=${actions}>
          <div slot="navigation">
            <cds-overflow-menu>
              <span slot="tooltip-content">Options</span>
              <cds-menu>
                <cds-menu-item label="Settings"></cds-menu-item>
              </cds-menu>
            </cds-overflow-menu>
          </div>
        </cds-aichat-chat-header>`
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
        <cds-aichat-chat-header>
          <span slot="title">Title</span>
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
        {
          renderIcon: Close,
          iconDescription: 'Close',
          onClick: () => {},
        },
      ];

      const el = await fixture<CdsAiChatHeader>(html`
        <cds-aichat-chat-header .actions=${actions} overflow>
          <div slot="navigation"><button type="button">Back</button></div>
          <span slot="title">title <strong>name</strong></span>
        </cds-aichat-chat-header>
      `);

      expect(el.actions).to.deep.equal(actions);
      expect(el.overflow).to.be.true;

      const toolbar = await renderedToolbar(el);
      expect(shownInToolbarSlot(toolbar, 'title')[0].textContent).to.equal(
        'title name'
      );
      expect(shownInToolbarSlot(toolbar, 'navigation')).to.have.length(1);
    });
  });
});
