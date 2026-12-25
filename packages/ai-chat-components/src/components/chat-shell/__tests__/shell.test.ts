/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import '@carbon/ai-chat-components/es/components/chat-shell/index.js';
import CDSAIChatShell from '@carbon/ai-chat-components/es/components/chat-shell/src/shell.js';

/**
 * This repository uses the @web/test-runner library for testing
 * Documentation on writing tests, plugins, and commands
 * here: https://modern-web.dev/docs/test-runner/overview/
 */

const nextFrame = (frames = 1) =>
  new Promise<void>((resolve) => {
    const tick = () => {
      if (frames <= 0) {
        resolve();
        return;
      }
      frames -= 1;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(tick);
      } else {
        setTimeout(tick, 0);
      }
    };

    tick();
  });

describe('cds-aichat-shell', function () {
  // ========== Basic Rendering Tests ==========
  describe('Basic Rendering', () => {
    it('should render with minimum attributes', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell></cds-aichat-shell>`
      );
      expect(el).to.be.instanceOf(CDSAIChatShell);
      expect(el.shadowRoot).to.exist;
    });

    it('should have default property values', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell></cds-aichat-shell>`
      );
      expect(el.aiEnabled).to.be.false;
      expect(el.showFrame).to.be.false;
      expect(el.cornerAll).to.equal('square');
      expect(el.cornerStartStart).to.be.undefined;
      expect(el.cornerStartEnd).to.be.undefined;
      expect(el.cornerEndStart).to.be.undefined;
      expect(el.cornerEndEnd).to.be.undefined;
      expect(el.showHistory).to.be.false;
      expect(el.showWorkspace).to.be.false;
      expect(el.workspaceLocation).to.equal('start');
      expect(el.historyLocation).to.equal('start');
    });

    it('should render shell root element', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell).to.exist;
    });
  });

  // ========== Property/Attribute Tests ==========
  describe('Properties and Attributes', () => {
    it('should reflect ai-enabled attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell ai-enabled></cds-aichat-shell>`
      );
      expect(el.aiEnabled).to.be.true;
      expect(el.hasAttribute('ai-enabled')).to.be.true;
    });

    it('should reflect show-frame attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell show-frame></cds-aichat-shell>`
      );
      expect(el.showFrame).to.be.true;
      expect(el.hasAttribute('show-frame')).to.be.true;
    });

    it('should reflect corner-all attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-all="round"></cds-aichat-shell>`
      );
      expect(el.cornerAll).to.equal('round');
      expect(el.getAttribute('corner-all')).to.equal('round');
    });

    it('should reflect corner-start-start attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-start-start="round"></cds-aichat-shell>`
      );
      expect(el.cornerStartStart).to.equal('round');
      expect(el.getAttribute('corner-start-start')).to.equal('round');
    });

    it('should reflect corner-start-end attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-start-end="round"></cds-aichat-shell>`
      );
      expect(el.cornerStartEnd).to.equal('round');
      expect(el.getAttribute('corner-start-end')).to.equal('round');
    });

    it('should reflect corner-end-start attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-end-start="round"></cds-aichat-shell>`
      );
      expect(el.cornerEndStart).to.equal('round');
      expect(el.getAttribute('corner-end-start')).to.equal('round');
    });

    it('should reflect corner-end-end attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-end-end="round"></cds-aichat-shell>`
      );
      expect(el.cornerEndEnd).to.equal('round');
      expect(el.getAttribute('corner-end-end')).to.equal('round');
    });

    it('should reflect show-history attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell show-history></cds-aichat-shell>`
      );
      expect(el.showHistory).to.be.true;
      expect(el.hasAttribute('show-history')).to.be.true;
    });

    it('should reflect show-workspace attribute', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell show-workspace></cds-aichat-shell>`
      );
      expect(el.showWorkspace).to.be.true;
      expect(el.hasAttribute('show-workspace')).to.be.true;
    });

    it('should reflect workspace-location attribute with start value', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell workspace-location="start"></cds-aichat-shell>`
      );
      expect(el.workspaceLocation).to.equal('start');
      expect(el.getAttribute('workspace-location')).to.equal('start');
    });

    it('should reflect workspace-location attribute with end value', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell workspace-location="end"></cds-aichat-shell>`
      );
      expect(el.workspaceLocation).to.equal('end');
      expect(el.getAttribute('workspace-location')).to.equal('end');
    });

    it('should reflect history-location attribute with start value', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell history-location="start"></cds-aichat-shell>`
      );
      expect(el.historyLocation).to.equal('start');
      expect(el.getAttribute('history-location')).to.equal('start');
    });

    it('should reflect history-location attribute with end value', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell history-location="end"></cds-aichat-shell>`
      );
      expect(el.historyLocation).to.equal('end');
      expect(el.getAttribute('history-location')).to.equal('end');
    });
  });

  // ========== CSS Class Application Tests ==========
  describe('CSS Classes', () => {
    it('should apply ai-theme class when aiEnabled is true', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell ai-enabled></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('ai-theme')).to.be.true;
    });

    it('should not apply ai-theme class when aiEnabled is false', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('ai-theme')).to.be.false;
    });

    it('should apply frameless class when showFrame is false', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('frameless')).to.be.true;
    });

    it('should not apply frameless class when showFrame is true', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell show-frame></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('frameless')).to.be.false;
    });

    it('should apply rounded class when corner-all is round', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-all="round"></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('rounded')).to.be.true;
    });

    it('should not apply rounded class when all corners are square', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-all="square"></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('rounded')).to.be.false;
    });

    it('should apply rounded class when any individual corner is round', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-start-start="round"></cds-aichat-shell>`
      );
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('rounded')).to.be.true;
    });

    it('should apply has-header-content class when header slot has content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="header">Header Content</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('has-header-content')).to.be.true;
    });

    it('should apply has-footer-content class when footer slot has content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="footer">Footer Content</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;
      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('has-footer-content')).to.be.true;
    });
  });

  // ========== Slot Content Tests ==========
  describe('Slot Content', () => {
    it('should render header slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="header">Header Content</div>
        </cds-aichat-shell>`
      );
      const headerSlot = el.shadowRoot!.querySelector(
        'slot[name="header"]'
      ) as HTMLSlotElement;
      expect(headerSlot).to.exist;
      const assigned = headerSlot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
      expect(assigned[0].textContent).to.equal('Header Content');
    });

    it('should render header-after slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="header-after">Header After Content</div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="header-after"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });

    it('should render messages slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="messages">Messages Content</div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="messages"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });

    it('should render input slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="input">Input Content</div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="input"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });

    it('should render input-before slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="input-before">Input Before Content</div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="input-before"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });

    it('should render input-after slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="input-after">Input After Content</div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="input-after"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });

    it('should render footer slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="footer">Footer Content</div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="footer"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });

    it('should render panels slot content', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="panels">
            <cds-aichat-panel>Panel Content</cds-aichat-panel>
          </div>
        </cds-aichat-shell>`
      );
      const slot = el.shadowRoot!.querySelector(
        'slot[name="panels"]'
      ) as HTMLSlotElement;
      expect(slot).to.exist;
      const assigned = slot.assignedElements({ flatten: true });
      expect(assigned.length).to.equal(1);
    });
  });

  // ========== History Integration Tests ==========
  describe('History Integration', () => {
    it('should render history slot when showHistory is true', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell show-history>
          <div slot="history">History Content</div>
        </cds-aichat-shell>`
      );
      const historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.exist;
    });

    it('should not render history slot when showHistory is false', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="history">History Content</div>
        </cds-aichat-shell>`
      );
      const historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.not.exist;
    });

    it('should restart history observer when showHistory changes dynamically', async () => {
      // Create element with showHistory initially false
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          style="
            width: 700px;
            display: block;
            --cds-aichat-messages-min-width: 320px;
            --cds-aichat-history-width: 320px;
          ">
          <div slot="history">History Content</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;

      // History should not be rendered initially
      let historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.not.exist;

      // Enable showHistory
      el.showHistory = true;
      await el.updateComplete;
      await nextFrame(2);

      // History should now be rendered (width 700px > required 640px)
      historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.exist;
    });

    it('should hide history when container is too narrow after showHistory is enabled', async () => {
      // Create element with narrow width (less than 640px required)
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          style="
            width: 500px;
            display: block;
            --cds-aichat-messages-min-width: 320px;
            --cds-aichat-history-width: 320px;
          ">
          <div slot="history">History Content</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;

      // Enable showHistory
      el.showHistory = true;
      await el.updateComplete;
      await nextFrame(2);

      // History should not be rendered due to insufficient width
      const historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.not.exist;
    });

    it('should show history when container width increases above threshold', async () => {
      // Create element with narrow width initially
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          show-history
          style="
            width: 500px;
            display: block;
            --cds-aichat-messages-min-width: 320px;
            --cds-aichat-history-width: 320px;
          ">
          <div slot="history">History Content</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;
      await nextFrame(2);

      // History should not be rendered due to insufficient width
      let historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.not.exist;

      // Increase width to above threshold (640px)
      el.style.width = '700px';
      await el.updateComplete;
      await nextFrame(2);

      // History should now be rendered
      historyContainer = el.shadowRoot!.querySelector('.history');
      expect(historyContainer).to.exist;
    });
  });

  describe('History visibility announcements', () => {
    const SHOWN = 'Conversation history is now visible';
    const HIDDEN = 'Conversation history is now hidden';

    /** Renders a laid-out shell that asks for 640px to show history, and records what it announces. */
    const createShell = async (width: number, showHistory: boolean) => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          ?show-history=${showHistory}
          style="
            width: ${width}px;
            display: block;
            --cds-aichat-messages-min-width: 320px;
            --cds-aichat-history-width: 320px;
          ">
          <div slot="history">History Content</div>
        </cds-aichat-shell>`
      );
      await waitUntil(
        () => !el.shadowRoot!.querySelector('.shell.initializing'),
        'the shell never finished its first layout'
      );

      const announced: string[] = [];
      const observer = new MutationObserver((records) => {
        for (const { addedNodes } of records) {
          for (const node of addedNodes) {
            announced.push(node.textContent!.trim());
          }
        }
      });
      el.shadowRoot!.querySelectorAll('[aria-live]').forEach((region) =>
        observer.observe(region, { childList: true })
      );
      const waitForAnnouncements = (count: number) =>
        waitUntil(
          () => announced.length >= count,
          `expected ${count} announcements`
        );
      return { el, announced, waitForAnnouncements };
    };

    /** Resizes the shell, then outlasts the announcer's delay so a wrong announcement can't be missed. */
    const resizeAndSettle = async (el: CDSAIChatShell, width: string) => {
      el.style.width = width;
      await new Promise((resolve) => setTimeout(resolve, 400));
    };

    it('says nothing when history turns on in a shell too narrow for it, then announces it showing and hiding', async () => {
      const { el, announced, waitForAnnouncements } = await createShell(
        500,
        false
      );

      el.showHistory = true;
      await el.updateComplete;
      await resizeAndSettle(el, '500px');
      expect(el.shadowRoot!.querySelector('.history')).to.not.exist;
      expect(announced).to.deep.equal([]);

      el.style.width = '700px';
      await waitForAnnouncements(1);
      el.style.width = '500px';
      await waitForAnnouncements(2);
      expect(announced).to.deep.equal([SHOWN, HIDDEN]);
    });

    it('announces history hiding after it turned on in a shell wide enough for it', async () => {
      const { el, announced, waitForAnnouncements } = await createShell(
        700,
        false
      );

      el.showHistory = true;
      await el.updateComplete;
      await nextFrame(2);
      expect(el.shadowRoot!.querySelector('.history')).to.exist;

      el.style.width = '500px';
      await waitForAnnouncements(1);
      expect(announced).to.deep.equal([HIDDEN]);
    });

    it('says nothing about closed history as the width changes, or when it reopens with no room', async () => {
      const { el, announced } = await createShell(700, true);

      el.showHistory = false;
      await el.updateComplete;
      await resizeAndSettle(el, '500px');
      await resizeAndSettle(el, '700px');
      await resizeAndSettle(el, '500px');

      el.showHistory = true;
      await resizeAndSettle(el, '500px');
      expect(el.shadowRoot!.querySelector('.history')).to.not.exist;
      expect(announced).to.deep.equal([]);
    });

    it('announces closed history showing when it reopens as the shell widens', async () => {
      const { el, announced, waitForAnnouncements } = await createShell(
        700,
        true
      );

      el.showHistory = false;
      await el.updateComplete;
      await resizeAndSettle(el, '500px');

      el.style.width = '700px';
      el.showHistory = true;
      await waitForAnnouncements(1);
      expect(announced).to.deep.equal([SHOWN]);
    });

    it('ignores a width measured before history reopened', async () => {
      const { el, announced } = await createShell(500, true);

      // Like the chat, a host that observed the width before the shell did gets
      // its frame first, and reopens history while the shell's frame waits.
      const hostObserver = new ResizeObserver(() => {
        if (el.offsetWidth !== 510) {
          return;
        }
        hostObserver.disconnect();
        requestAnimationFrame(() => {
          el.style.width = '700px';
          el.showHistory = true;
        });
      });
      hostObserver.observe(el);
      el.showHistory = false;
      await el.updateComplete;

      el.style.width = '510px';
      await waitUntil(() => el.showHistory, 'the host never reopened history');
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(announced).to.deep.equal([SHOWN]);
    });

    it('says nothing when history reopens with no room after the shell was reattached', async () => {
      const { el, announced } = await createShell(700, true);
      const parent = el.parentElement!;

      el.remove();
      await new Promise((resolve) => setTimeout(resolve, 50));
      el.showHistory = false;
      parent.append(el);
      await resizeAndSettle(el, '500px');

      el.showHistory = true;
      await resizeAndSettle(el, '500px');
      expect(announced).to.deep.equal([]);
    });

    it('announces hiding and showing when the host turns history off and on with the width', async () => {
      const { el, announced, waitForAnnouncements } = await createShell(
        700,
        true
      );

      el.style.width = '500px';
      el.showHistory = false;
      await waitForAnnouncements(1);

      el.style.width = '700px';
      el.showHistory = true;
      await waitForAnnouncements(2);
      expect(announced).to.deep.equal([HIDDEN, SHOWN]);
    });
  });

  // ========== COMPREHENSIVE ROUNDED CORNERS TESTS ==========
  describe('Rounded Corners - Per-Corner Control', () => {
    describe('Base Rounded Corners Behavior', () => {
      it('should apply rounded class when corner-all is round', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round"></cds-aichat-shell>`
        );
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('rounded')).to.be.true;
      });

      it('should not apply rounded class when corner-all is square', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="square"></cds-aichat-shell>`
        );
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('rounded')).to.be.false;
      });

      it('should apply rounded class when any individual corner is round', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-end-end="round"></cds-aichat-shell>`
        );
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('rounded')).to.be.true;
      });

      it('should work with frameless mode', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round"></cds-aichat-shell>`
        );
        const shell = el.shadowRoot!.querySelector('.shell');
        // Frameless is default (showFrame=false), so rounded should still be applied
        expect(shell!.classList.contains('rounded')).to.be.true;
        expect(shell!.classList.contains('frameless')).to.be.true;
      });
    });

    describe('Per-Corner CSS Custom Properties', () => {
      it('should set CSS custom properties for all corners when corner-all is round', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round"></cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector<HTMLElement>('.shell');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-start-base'
          )
        ).to.equal('0.5rem');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-end-base'
          )
        ).to.equal('0.5rem');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-start-base'
          )
        ).to.equal('0.5rem');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-end-base'
          )
        ).to.equal('0.5rem');
      });

      it('should set CSS custom properties to 0 when corner-all is square', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="square"></cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector<HTMLElement>('.shell');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-start-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-end-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-start-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-end-base'
          )
        ).to.equal('0');
      });

      it('should override corner-all with individual corner attributes', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell
            corner-all="square"
            corner-start-start="round"></cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector<HTMLElement>('.shell');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-start-base'
          )
        ).to.equal('0.5rem');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-end-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-start-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-end-base'
          )
        ).to.equal('0');
      });

      it('should support mixed corner configurations', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell
            corner-start-start="round"
            corner-start-end="square"
            corner-end-start="square"
            corner-end-end="round"></cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector<HTMLElement>('.shell');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-start-base'
          )
        ).to.equal('0.5rem');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-start-end-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-start-base'
          )
        ).to.equal('0');
        expect(
          getComputedStyle(shell!).getPropertyValue(
            '--cds-aichat-border-radius-end-end-base'
          )
        ).to.equal('0.5rem');
      });
    });

    describe('Slot Content Detection', () => {
      it('should apply has-header-content class when header has content', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round">
            <div slot="header">Header</div>
          </cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('has-header-content')).to.be.true;
      });

      it('should detect header content with text nodes', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round">
            <span slot="header">Text content</span>
          </cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('has-header-content')).to.be.true;
      });

      it('should apply has-footer-content class when footer has content', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round">
            <div slot="footer">Footer</div>
          </cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('has-footer-content')).to.be.true;
      });

      it('should not detect element nodes with only whitespace', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round">
            <div slot="header"></div>
          </cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('has-header-content')).to.be.false;
      });

      it('should handle nested elements in slots', async () => {
        const el = await fixture<CDSAIChatShell>(
          html`<cds-aichat-shell corner-all="round">
            <div slot="header">
              <span><strong>Nested</strong> Header</span>
            </div>
          </cds-aichat-shell>`
        );
        await el.updateComplete;
        const shell = el.shadowRoot!.querySelector('.shell');
        expect(shell!.classList.contains('has-header-content')).to.be.true;
      });
    });
  });

  // ========== Workspace Integration Tests ==========
  describe('Workspace Integration', () => {
    let originalConsoleTrace: typeof console.trace;

    beforeEach(() => {
      originalConsoleTrace = console.trace;
      console.trace = () => {};
    });

    afterEach(() => {
      console.trace = originalConsoleTrace;
    });

    it('should render workspace inline when width supports container mode', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          show-workspace
          style="
            width: 900px;
            display: block;
            --cds-aichat-workspace-min-width: 200px;
            --cds-aichat-messages-min-width: 300px;
            --cds-aichat-history-width: 0px;
          ">
          <div slot="workspace">Workspace Content</div>
        </cds-aichat-shell>`
      );

      await el.updateComplete;

      const inlineWorkspace = el.shadowRoot!.querySelector('.workspace');
      const panel = el.shadowRoot!.querySelector(
        'cds-aichat-panel[data-internal-panel]'
      );

      expect(inlineWorkspace).to.exist;
      expect(panel).to.not.exist;
      expect(el.hasAttribute('workspace-in-container')).to.be.true;
      expect(el.hasAttribute('workspace-in-panel')).to.be.false;
    });

    it('should render workspace in a panel and open after animation frame', async () => {
      const requiredWidth = window.innerWidth + 200;
      const workspaceMinWidth = requiredWidth - 320;

      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          show-workspace
          style="
            width: 600px;
            display: block;
            --cds-aichat-workspace-min-width: ${workspaceMinWidth}px;
            --cds-aichat-messages-min-width: 320px;
            --cds-aichat-history-width: 0px;
          ">
          <div slot="workspace">Workspace Content</div>
        </cds-aichat-shell>`
      );

      await el.updateComplete;

      const panelBefore = el.shadowRoot!.querySelector(
        'cds-aichat-panel[data-internal-panel]'
      ) as HTMLElement | null;
      expect(panelBefore).to.exist;
      expect(panelBefore?.hasAttribute('open')).to.be.false;

      await nextFrame(2);
      await el.updateComplete;

      const panelAfter = el.shadowRoot!.querySelector(
        'cds-aichat-panel[data-internal-panel]'
      ) as HTMLElement | null;
      expect(panelAfter).to.exist;
      expect(panelAfter?.hasAttribute('open')).to.be.true;
      expect(el.hasAttribute('workspace-in-panel')).to.be.true;
      expect(el.hasAttribute('workspace-in-container')).to.be.false;
    });

    it('should remove panel after closeend when workspace is hidden', async () => {
      const requiredWidth = window.innerWidth + 200;
      const workspaceMinWidth = requiredWidth - 320;

      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          show-workspace
          style="
            width: 600px;
            display: block;
            --cds-aichat-workspace-min-width: ${workspaceMinWidth}px;
            --cds-aichat-messages-min-width: 320px;
            --cds-aichat-history-width: 0px;
          ">
          <div slot="workspace">Workspace Content</div>
        </cds-aichat-shell>`
      );

      await el.updateComplete;
      await nextFrame(2);
      await el.updateComplete;

      const panelOpen = el.shadowRoot!.querySelector(
        'cds-aichat-panel[data-internal-panel]'
      ) as HTMLElement | null;
      expect(panelOpen).to.exist;
      expect(panelOpen?.hasAttribute('open')).to.be.true;

      el.showWorkspace = false;
      await el.updateComplete;
      await nextFrame();
      await el.updateComplete;

      const panelClosing = el.shadowRoot!.querySelector(
        'cds-aichat-panel[data-internal-panel]'
      ) as HTMLElement | null;
      expect(panelClosing).to.exist;
      expect(panelClosing?.hasAttribute('open')).to.be.false;

      panelClosing?.dispatchEvent(new CustomEvent('closeend'));
      await el.updateComplete;

      const panelAfterClose = el.shadowRoot!.querySelector(
        'cds-aichat-panel[data-internal-panel]'
      );
      expect(panelAfterClose).to.not.exist;
    });
  });

  // ========== DOM Move / Reconnect Tests ==========
  describe('DOM move survival', () => {
    it('keeps observing slot changes after a same-task move', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="header">Header</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;

      const container1 = el.parentElement!;
      const container2 = document.createElement('div');
      container1.appendChild(container2);

      // Move: remove then immediately re-append in the same task.
      container1.removeChild(el);
      container2.appendChild(el);

      // Allow the deferred teardown timer (macrotask) to resolve — the
      // connectedCallback should have cancelled it before it fired.
      await new Promise<void>((resolve) => setTimeout(resolve, 10));
      await el.updateComplete;

      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('has-header-content')).to.be.true;

      const header = el.querySelector('[slot="header"]')!;
      header.remove();
      await nextFrame();
      await el.updateComplete;
      expect(shell!.classList.contains('has-header-content')).to.be.false;

      el.appendChild(header);
      await nextFrame();
      await el.updateComplete;
      expect(shell!.classList.contains('has-header-content')).to.be.true;
    });

    it('resumes observing slot changes after teardown and reconnect', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="header">Header</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;

      const container = el.parentElement!;

      // Real removal — wait long enough for the deferred teardown to fire.
      container.removeChild(el);
      await new Promise<void>((resolve) => setTimeout(resolve, 10));

      // Re-attach after teardown has completed.
      const container2 = document.createElement('div');
      container.appendChild(container2);
      container2.appendChild(el);

      // Allow Lit's update cycle to run.
      await el.updateComplete;

      const shell = el.shadowRoot!.querySelector('.shell');
      expect(shell!.classList.contains('has-header-content')).to.be.true;

      const header = el.querySelector('[slot="header"]')!;
      header.remove();
      await nextFrame();
      await el.updateComplete;
      expect(shell!.classList.contains('has-header-content')).to.be.false;

      el.appendChild(header);
      await nextFrame();
      await el.updateComplete;
      expect(shell!.classList.contains('has-header-content')).to.be.true;
    });

    for (const teardown of [false, true]) {
      it(`resumes an interrupted workspace panel opening after ${teardown ? 'teardown and reconnect' : 'a same-task move'}`, async () => {
        const requestFrame = window.requestAnimationFrame;
        const cancelFrame = window.cancelAnimationFrame;
        const frames = new Map<number, FrameRequestCallback>();
        let frameId = 0;
        const flushFrame = () => {
          const callbacks = Array.from(frames.values());
          frames.clear();
          callbacks.forEach((callback) => callback(performance.now()));
        };
        window.requestAnimationFrame = (callback) => {
          frames.set(++frameId, callback);
          return frameId;
        };
        window.cancelAnimationFrame = (id) => {
          frames.delete(id);
        };

        try {
          const workspaceMinWidth = window.innerWidth + 200 - 320;
          const el = await fixture<CDSAIChatShell>(
            html`<cds-aichat-shell
              show-workspace
              style="
              width: 600px;
              display: block;
              --cds-aichat-workspace-min-width: ${workspaceMinWidth}px;
              --cds-aichat-messages-min-width: 320px;
              --cds-aichat-history-width: 0px;
            ">
              <div slot="workspace">Workspace Content</div>
            </cds-aichat-shell>`
          );
          await el.updateComplete;

          const panel = el.shadowRoot!.querySelector<HTMLElement>(
            'cds-aichat-panel[data-internal-panel]'
          )!;
          expect(panel).to.exist;
          expect(panel.hasAttribute('open'), 'panel before removal').to.be
            .false;

          flushFrame();
          const container = el.parentElement!;
          el.remove();
          flushFrame();
          await el.updateComplete;

          expect(panel.hasAttribute('open'), 'panel while detached').to.be
            .false;
          if (teardown) {
            await new Promise<void>((resolve) => setTimeout(resolve, 10));
            flushFrame();
            flushFrame();
            expect(panel.hasAttribute('open'), 'panel after teardown').to.be
              .false;
          }

          container.appendChild(el);
          flushFrame();
          flushFrame();
          await el.updateComplete;

          expect(panel.hasAttribute('open')).to.be.true;
          expect(el.hasAttribute('workspace-in-panel')).to.be.true;
        } finally {
          window.requestAnimationFrame = requestFrame;
          window.cancelAnimationFrame = cancelFrame;
        }
      });
    }

    it('preserves slot content across a same-task DOM move', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell>
          <div slot="messages">Messages</div>
          <div slot="input">Input area</div>
        </cds-aichat-shell>`
      );
      await el.updateComplete;

      const parent1 = el.parentElement!;
      const parent2 = document.createElement('div');
      document.body.appendChild(parent2);

      // Same-task move
      parent1.removeChild(el);
      parent2.appendChild(el);

      await new Promise<void>((resolve) => setTimeout(resolve, 10));
      await el.updateComplete;

      const messagesSlot = el.shadowRoot!.querySelector(
        'slot[name="messages"]'
      ) as HTMLSlotElement;
      expect(messagesSlot.assignedElements({ flatten: true }).length).to.equal(
        1
      );

      const inputSlot = el.shadowRoot!.querySelector(
        'slot[name="input"]'
      ) as HTMLSlotElement;
      expect(inputSlot.assignedElements({ flatten: true }).length).to.equal(1);

      document.body.removeChild(parent2);
    });
  });

  // ========== content-max-width / at-max-width Tests ==========
  describe('content-max-width and at-max-width class', () => {
    it('should apply at-max-width when content-max-width is not set, regardless of container width', async () => {
      // Container is wider than the 672px messages-max-width threshold, but
      // content-max-width is absent, so at-max-width must still be present.
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          style="width: 673px; display: block;"></cds-aichat-shell>`
      );
      await el.updateComplete;
      await nextFrame(2);

      const inputAndMessages = el.shadowRoot!.querySelector(
        '.input-and-messages'
      );
      expect(inputAndMessages!.classList.contains('at-max-width')).to.be.true;
    });

    it('should apply at-max-width when content-max-width is not set and container is narrower than 672px', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          style="width: 400px; display: block;"></cds-aichat-shell>`
      );
      await el.updateComplete;
      await nextFrame(2);

      const inputAndMessages = el.shadowRoot!.querySelector(
        '.input-and-messages'
      );
      expect(inputAndMessages!.classList.contains('at-max-width')).to.be.true;
    });

    it('should apply at-max-width when content-max-width is set and container fits within 672px', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          content-max-width
          style="width: 400px; display: block;"></cds-aichat-shell>`
      );
      await el.updateComplete;
      await nextFrame(2);

      const inputAndMessages = el.shadowRoot!.querySelector(
        '.input-and-messages'
      );
      expect(inputAndMessages!.classList.contains('at-max-width')).to.be.true;
    });

    it('should NOT apply at-max-width when content-max-width is set and container exceeds 672px', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          content-max-width
          style="width: 673px; display: block;"></cds-aichat-shell>`
      );
      await el.updateComplete;
      await nextFrame(2);

      const inputAndMessages = el.shadowRoot!.querySelector(
        '.input-and-messages'
      );
      expect(inputAndMessages!.classList.contains('at-max-width')).to.be.false;
    });

    it('should restore at-max-width when content-max-width attribute is removed', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          content-max-width
          style="width: 673px; display: block;"></cds-aichat-shell>`
      );
      await el.updateComplete;
      await nextFrame(2);

      // Confirm it starts without at-max-width
      let inputAndMessages = el.shadowRoot!.querySelector(
        '.input-and-messages'
      );
      expect(inputAndMessages!.classList.contains('at-max-width')).to.be.false;

      // Remove content-max-width — at-max-width must now be applied unconditionally
      el.contentMaxWidth = false;
      await el.updateComplete;

      inputAndMessages = el.shadowRoot!.querySelector('.input-and-messages');
      expect(inputAndMessages!.classList.contains('at-max-width')).to.be.true;
    });
  });

  // ========== Snapshot Tests ==========
  describe('Snapshots', () => {
    it('should match snapshot with default configuration', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell></cds-aichat-shell>`
      );
      await expect(el).dom.to.equalSnapshot();
    });

    it('should match snapshot with rounded corners', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell corner-all="round"></cds-aichat-shell>`
      );
      await expect(el).dom.to.equalSnapshot();
    });

    it('should match snapshot with all properties enabled', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          ai-enabled
          show-frame
          corner-all="round"
          show-history
          show-workspace></cds-aichat-shell>`
      );
      await expect(el).dom.to.equalSnapshot();
    });

    it('should match snapshot with mixed corner configuration', async () => {
      const el = await fixture<CDSAIChatShell>(
        html`<cds-aichat-shell
          corner-start-start="round"
          corner-end-end="round"></cds-aichat-shell>`
      );
      await expect(el).dom.to.equalSnapshot();
    });
  });
});
