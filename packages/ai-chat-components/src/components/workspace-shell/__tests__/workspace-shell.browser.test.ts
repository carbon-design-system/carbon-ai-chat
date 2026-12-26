/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import '../index.js';
import '../../toolbar/index.js';
import { resetMouse, sendMouse } from '../../../__tests__/browser/input.js';
import Launch16 from '@carbon/icons/es/launch/16.js';
import Maximize16 from '@carbon/icons/es/maximize/16.js';
import Close16 from '@carbon/icons/es/close/16.js';
import CDSAIChatWorkspaceShell from '../src/workspace-shell.js';
import CDSAIChatWorkspaceShellHeader from '../src/workspace-shell-header.js';
import CDSAIChatWorkspaceShellBody from '../src/workspace-shell-body.js';
import CDSAIChatWorkspaceShellFooter from '../src/workspace-shell-footer.js';

const actions = [
  {
    text: 'Launch',
    icon: Launch16,
    size: 'md',
    onClick: () => {},
  },
  {
    text: 'Maximize',
    icon: Maximize16,
    size: 'md',
    onClick: () => {},
  },
  {
    text: 'Close',
    fixed: true,
    icon: Close16,
    size: 'md',
    onClick: () => {},
  },
];

const footerActions = [
  {
    id: 'secondary',
    label: 'Secondary',
    kind: 'secondary',
    payload: { test: 'value' },
  },
  {
    id: 'primary',
    label: 'Primary',
    kind: 'primary',
    payload: { test: 'value' },
  },
  {
    id: 'ghost',
    label: 'Ghost',
    kind: 'ghost',
    payload: { test: 'value' },
  },
];

describe('aichat workspace shell', function () {
  it('fits beside a flex sibling under a page sizing reset and contains overflow', async () => {
    const container = await fixture<HTMLElement>(html`
      <div style="display: flex; inline-size: 600px; block-size: 400px;">
        <style>
          cds-aichat-workspace-shell {
            box-sizing: content-box;
          }
        </style>
        <div style="flex: 0 0 200px;">Sidebar</div>
        <cds-aichat-workspace-shell>
          <div slot="body">${'Long content '.repeat(100)}</div>
        </cds-aichat-workspace-shell>
      </div>
    `);
    const el = container.querySelector(
      'cds-aichat-workspace-shell'
    ) as CDSAIChatWorkspaceShell;
    await el.updateComplete;
    const shell = el.shadowRoot!.querySelector(
      '.cds-aichat-workspace-shell'
    ) as HTMLElement;
    const body = el.querySelector('[slot="body"]') as HTMLElement;
    body.style.whiteSpace = 'nowrap';

    expect(el.getBoundingClientRect().width).to.be.closeTo(400, 0.5);
    expect(shell.getBoundingClientRect().width).to.be.closeTo(400, 0.5);
    expect(shell.getBoundingClientRect().height).to.be.closeTo(400, 0.5);
    expect(container.scrollWidth).to.equal(container.clientWidth);
    expect(shell.scrollWidth).to.be.greaterThan(shell.clientWidth);
    shell.scrollLeft = 20;
    expect(shell.scrollLeft).to.equal(20);
  });

  it('fills the notification width without changing notifications outside the shell', async () => {
    const container = await fixture<HTMLElement>(html`
      <div style="inline-size: 600px; block-size: 400px;">
        <style>
          .page-notification {
            box-sizing: border-box;
            border: 1px solid;
            max-inline-size: 18rem;
            min-inline-size: 18rem;
            padding: 16px;
          }
        </style>
        <div class="page-notification" slot="notification">Outside</div>
        <cds-aichat-workspace-shell>
          <div class="page-notification" slot="notification">Inside</div>
        </cds-aichat-workspace-shell>
      </div>
    `);
    const el = container.querySelector(
      'cds-aichat-workspace-shell'
    ) as CDSAIChatWorkspaceShell;
    await el.updateComplete;

    const notification = el.querySelector(
      '[slot="notification"]'
    ) as HTMLElement;
    const outside = container.querySelector(
      '.page-notification'
    ) as HTMLElement;
    expect(notification.getBoundingClientRect().width).to.be.closeTo(598, 0.5);
    expect(outside.getBoundingClientRect().width).to.be.closeTo(288, 0.5);

    container.style.inlineSize = '240px';
    expect(notification.getBoundingClientRect().width).to.be.closeTo(238, 0.5);
  });

  it('should render cds-aichat-workspace-shell in DOM', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell></cds-aichat-workspace-shell>`
    );

    expect(el).to.be.instanceOf(CDSAIChatWorkspaceShell);
  });

  it('should render toolbar inside the toolbar slot', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell>
        <cds-aichat-toolbar
          slot="toolbar"
          ?overflow=${true}
          .actions=${actions}>
          <div slot="title">Toolbar</div>
          <cds-ai-label autoalign="" slot="toolbar-ai-label" size="2xs">
            <div slot="body-text">
              <p class="secondary">
                Lorem ipsum dolor sit amet, di os consectetur adipiscing elit,
                sed do eiusmod tempor incididunt ut fsil labore et dolore magna
                aliqua.
              </p>
            </div>
          </cds-ai-label>
        </cds-aichat-toolbar>
      </cds-aichat-workspace-shell>`
    );
    expect(el).to.be.instanceOf(CDSAIChatWorkspaceShell);
    // Query slotted content (light DOM)
    const toolbar = el.querySelector('cds-aichat-toolbar');
    expect(toolbar).to.exist;
    // Find the slot inside the shadowRoot
    const toolbarSlot = el.shadowRoot!.querySelector(
      'slot[name="toolbar"]'
    ) as HTMLSlotElement;
    expect(toolbarSlot).to.exist;
    // Get the slotted elements
    const assigned = toolbarSlot!.assignedElements({ flatten: true });
    // Check that the toolbar was slotted
    expect(assigned.length).to.equal(1);
    expect(assigned[0].tagName.toLowerCase()).to.equal('cds-aichat-toolbar');
  });

  it('should render notification inside the notification slot', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell>
        <cds-inline-notification
          slot="notification"
          .title="Title"
          .subtitle="Subtitle"
          kind="warning"
          low-contrast=""
          hide-close-button>
        </cds-inline-notification>
      </cds-aichat-workspace-shell>`
    );
    expect(el).to.be.instanceOf(CDSAIChatWorkspaceShell);
    const notification = el.querySelector('cds-inline-notification');
    expect(notification).to.exist;
    const notificationSlot = el.shadowRoot!.querySelector(
      'slot[name="notification"]'
    ) as HTMLSlotElement;
    expect(notificationSlot).to.exist;
    const assigned = notificationSlot!.assignedElements({ flatten: true });
    expect(assigned.length).to.equal(1);
    expect(assigned[0].tagName.toLowerCase()).to.equal(
      'cds-inline-notification'
    );
  });
  it('should render cds-aichat-workspace-shell-header inside the header slot', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell>
        <cds-aichat-workspace-shell-header
          slot="header"
          title-text="Header Title"
          subtitle-text="Header Subtitle">
          <p>Description inside header</p>
          <cds-button kind="tertiary" slot="header-action">
            Edit Plan
          </cds-button>
        </cds-aichat-workspace-shell-header>
      </cds-aichat-workspace-shell>`
    );
    expect(el).to.be.instanceOf(CDSAIChatWorkspaceShell);
    const headerSlot = el.shadowRoot!.querySelector(
      'slot[name="header"]'
    ) as HTMLSlotElement;
    expect(headerSlot).to.exist;
    const assigned = headerSlot.assignedElements({ flatten: true });
    expect(assigned.length).to.equal(1);
    expect(assigned[0].tagName.toLowerCase()).to.equal(
      'cds-aichat-workspace-shell-header'
    );
  });
  it('should render cds-aichat-workspace-shell-body inside the body slot', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell>
        <cds-aichat-workspace-shell-body slot="body">
          <p>Some body content</p>
        </cds-aichat-workspace-shell-body>
      </cds-aichat-workspace-shell>`
    );

    expect(el).to.be.instanceOf(CDSAIChatWorkspaceShell);
    const bodySlot = el.shadowRoot!.querySelector(
      'slot[name="body"]'
    ) as HTMLSlotElement;

    expect(bodySlot).to.exist;
    const assigned = bodySlot.assignedElements({ flatten: true });

    expect(assigned.length).to.equal(1);
    expect(assigned[0].tagName.toLowerCase()).to.equal(
      'cds-aichat-workspace-shell-body'
    );
  });
  it('should render cds-aichat-workspace-shell-footer inside the footer slot', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell>
        <cds-aichat-workspace-shell-footer slot="footer">
          <cds-button
            size="2xl"
            data-index="1"
            kind="primary"
            slot="footer-action">
            Button
          </cds-button>

          <cds-button
            size="2xl"
            data-index="2"
            kind="secondary"
            slot="footer-action">
            Button
          </cds-button>

          <cds-button
            size="2xl"
            data-index="3"
            kind="ghost"
            slot="footer-action">
            Button
          </cds-button>
        </cds-aichat-workspace-shell-footer>
      </cds-aichat-workspace-shell>`
    );

    expect(el).to.be.instanceOf(CDSAIChatWorkspaceShell);
    const footerSlot = el.shadowRoot!.querySelector(
      'slot[name="footer"]'
    ) as HTMLSlotElement;
    expect(footerSlot).to.exist;
    const assigned = footerSlot.assignedElements({ flatten: true });
    expect(assigned.length).to.equal(1);
    expect(assigned[0].tagName.toLowerCase()).to.equal(
      'cds-aichat-workspace-shell-footer'
    );
  });
});
describe('CDSAIChatWorkspaceShellHeader - props and slot', () => {
  it('should set title-text and subtitle-text', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellHeader>(html`
      <cds-aichat-workspace-shell-header
        title-text="My Title"
        subtitle-text="My Subtitle"></cds-aichat-workspace-shell-header>
    `);
    expect(el.titleText).to.equal('My Title');
    expect(el.subTitleText).to.equal('My Subtitle');
    expect(el.getAttribute('title-text')).to.equal('My Title');
    expect(el.getAttribute('subtitle-text')).to.equal('My Subtitle');
  });
});
it('should correctly project header-action content into the slot', async () => {
  const el = await fixture<CDSAIChatWorkspaceShellHeader>(html`
    <cds-aichat-workspace-shell-header title-text="A" subtitle-text="B">
      <cds-button slot="header-action" kind="tertiary"> Edit </cds-button>
    </cds-aichat-workspace-shell-header>
  `);

  const slot = el.shadowRoot!.querySelector(
    'slot[name="header-action"]'
  ) as HTMLSlotElement;

  expect(slot).to.exist;

  const assigned = slot.assignedElements({ flatten: true });

  expect(assigned.length).to.equal(1);
  const btn = assigned[0] as HTMLElement;

  expect(btn.tagName.toLowerCase()).to.equal('cds-button');
  expect(btn.getAttribute('kind')).to.equal('tertiary');
  expect(btn.textContent?.trim()).to.equal('Edit');
});
describe('CDSAIChatWorkspaceShellBody - props', () => {
  it('should render body content', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellBody>(html`
      <cds-aichat-workspace-shell-body>
        <p>Body content</p>
      </cds-aichat-workspace-shell-body>
    `);
    const slot = el.shadowRoot!.querySelector('slot')!;
    const assigned = slot.assignedNodes({ flatten: true });
    const elementNodes = assigned.filter(
      (node) => node.nodeType === Node.ELEMENT_NODE
    ) as HTMLElement[];

    expect(elementNodes.length).to.equal(1);
    expect(elementNodes[0].tagName.toLowerCase()).to.equal('p');
    expect(elementNodes[0].textContent?.trim()).to.equal('Body content');
  });
});

/**
 * Resolves once `el` has (or lacks) attribute `name`. The footer sets
 * `data-stacked` in the update its ResizeObserver requests, after a frame.
 */
function untilAttribute(el: Element, name: string, present: boolean) {
  return new Promise<void>((resolve) => {
    if (el.hasAttribute(name) === present) {
      resolve();
      return;
    }
    const observer = new MutationObserver(() => {
      if (el.hasAttribute(name) === present) {
        observer.disconnect();
        resolve();
      }
    });
    observer.observe(el, { attributes: true, attributeFilter: [name] });
  });
}

const footerButtonLabels = (el: CDSAIChatWorkspaceShellFooter) =>
  Array.from(el.shadowRoot!.querySelectorAll('cds-button'), (button) =>
    button.textContent?.trim()
  );

describe('CDSAIChatWorkspaceShellFooter - props & events', () => {
  it('stacks its buttons, primary first, below 671px and unstacks when widened', async () => {
    const container = await fixture<HTMLElement>(html`
      <div style="inline-size: 400px;">
        <cds-aichat-workspace-shell-footer
          .actions=${footerActions}></cds-aichat-workspace-shell-footer>
      </div>
    `);
    const el = container.querySelector(
      'cds-aichat-workspace-shell-footer'
    ) as CDSAIChatWorkspaceShellFooter;

    await untilAttribute(el, 'data-stacked', true);
    expect(el.offsetWidth).to.equal(400);
    expect(footerButtonLabels(el)).to.deep.equal([
      'Primary',
      'Secondary',
      'Ghost',
    ]);

    container.style.inlineSize = '700px';
    await untilAttribute(el, 'data-stacked', false);
    expect(footerButtonLabels(el)).to.deep.equal([
      'Ghost',
      'Secondary',
      'Primary',
    ]);
  });

  it('should render footer-action buttons from the actions prop', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellFooter>(html`
      <cds-aichat-workspace-shell-footer .actions=${footerActions}>
      </cds-aichat-workspace-shell-footer>
    `);
    const buttons = Array.from(el.shadowRoot!.querySelectorAll('cds-button'));
    expect(buttons.length).to.equal(footerActions.length);
  });
  it('fires cds-aichat-workspace-shell-footer-clicked with correct detail', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellFooter>(html`
      <cds-aichat-workspace-shell-footer
        .actions=${footerActions}></cds-aichat-workspace-shell-footer>
    `);
    const eventPromise = new Promise<CustomEvent>((resolve) => {
      el.addEventListener(
        'cds-aichat-workspace-shell-footer-clicked',
        (e: Event) => resolve(e as CustomEvent),
        { once: true }
      );
    });
    const btnPrimary = Array.from(
      el.shadowRoot!.querySelectorAll('cds-button')
    ).find((b) => b.textContent?.trim() === 'Primary') as HTMLElement;
    btnPrimary.click();
    const event = await eventPromise;
    expect(event.detail).to.deep.equal(
      footerActions.find((a) => a.label === 'Primary')
    );
  });
});

describe('CDSAIChatWorkspaceShell - auto-collapsible header', () => {
  it('should not enable auto-collapsible by default', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell>
        <cds-aichat-workspace-shell-header
          title-text="Title"
          subtitle-text="Subtitle">
        </cds-aichat-workspace-shell-header>
      </cds-aichat-workspace-shell>`
    );

    expect(el.autoCollapsibleHeader).to.be.false;
    expect(el.hasAttribute('auto-collapsible-header')).to.be.false;
  });

  it('should enable auto-collapsible when attribute is set', async () => {
    const el = await fixture<CDSAIChatWorkspaceShell>(
      html`<cds-aichat-workspace-shell auto-collapsible-header>
        <cds-aichat-workspace-shell-header
          title-text="Title"
          subtitle-text="Subtitle">
        </cds-aichat-workspace-shell-header>
      </cds-aichat-workspace-shell>`
    );

    expect(el.autoCollapsibleHeader).to.be.true;
    expect(el.hasAttribute('auto-collapsible-header')).to.be.true;
  });

  it('should clean up collapsible attribute when auto-collapsible is disabled', async () => {
    // A shell shorter than twice the header leaves the body less room than
    // the header, so the manager makes the header collapsible.
    const wrapper = await fixture<HTMLDivElement>(
      html`<div style="block-size: 120px">
        <cds-aichat-workspace-shell auto-collapsible-header>
          <cds-aichat-workspace-shell-header
            title-text="Title"
            subtitle-text="Subtitle">
          </cds-aichat-workspace-shell-header>
        </cds-aichat-workspace-shell>
      </div>`
    );
    const el = wrapper.querySelector(
      'cds-aichat-workspace-shell'
    ) as CDSAIChatWorkspaceShell;
    const header = el.querySelector(
      'cds-aichat-workspace-shell-header'
    ) as CDSAIChatWorkspaceShellHeader;

    await waitUntil(
      () => header.hasAttribute('collapsible'),
      'the manager never made the header collapsible'
    );
    expect(header.hasAttribute('collapsible')).to.be.true;

    // Disable auto-collapsible
    el.autoCollapsibleHeader = false;
    await el.updateComplete;

    // Header should not have collapsible attribute
    expect(header.hasAttribute('collapsible')).to.be.false;
  });
});

describe('CDSAIChatWorkspaceShellHeader - collapsible behavior', () => {
  it('should not be collapsible by default', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellHeader>(html`
      <cds-aichat-workspace-shell-header
        title-text="Title"
        subtitle-text="Subtitle">
      </cds-aichat-workspace-shell-header>
    `);

    expect(el.collapsible).to.be.false;
    expect(el.hasAttribute('collapsible')).to.be.false;

    // Should render without details element
    const details = el.shadowRoot!.querySelector('details');
    expect(details).to.not.exist;
  });

  it('should render with details element when collapsible is true', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellHeader>(html`
      <cds-aichat-workspace-shell-header
        title-text="Title"
        subtitle-text="Subtitle"
        collapsible>
      </cds-aichat-workspace-shell-header>
    `);

    expect(el.collapsible).to.be.true;

    // Should render with details element
    const details = el.shadowRoot!.querySelector('details');
    expect(details).to.exist;

    // Should have summary with title
    const summary = details!.querySelector('summary');
    expect(summary).to.exist;
  });

  it('should toggle details element when collapsible changes', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellHeader>(html`
      <cds-aichat-workspace-shell-header
        title-text="Title"
        subtitle-text="Subtitle">
      </cds-aichat-workspace-shell-header>
    `);

    // Initially not collapsible
    let details = el.shadowRoot!.querySelector('details');
    expect(details).to.not.exist;

    // Make it collapsible
    el.collapsible = true;
    await el.updateComplete;

    details = el.shadowRoot!.querySelector('details');
    expect(details).to.exist;

    // Make it not collapsible again
    el.collapsible = false;
    await el.updateComplete;

    details = el.shadowRoot!.querySelector('details');
    expect(details).to.not.exist;
  });

  it('should fire workspace-header-toggle event when details is toggled', async () => {
    const el = await fixture<CDSAIChatWorkspaceShellHeader>(html`
      <cds-aichat-workspace-shell-header
        title-text="Title"
        subtitle-text="Subtitle"
        collapsible>
      </cds-aichat-workspace-shell-header>
    `);

    const eventPromise = new Promise<CustomEvent>((resolve) => {
      el.addEventListener(
        'workspace-header-toggle',
        (e: Event) => resolve(e as CustomEvent),
        { once: true }
      );
    });

    const details = el.shadowRoot!.querySelector(
      'details'
    ) as HTMLDetailsElement;
    expect(details).to.exist;

    // Toggle the details element
    details.open = true;
    details.dispatchEvent(new Event('toggle'));

    const event = await eventPromise;
    expect(event.detail.open).to.be.true;
  });
});

describe('CDSAIChatWorkspaceShellHeader - workspace-header-toggle', () => {
  afterEach(() => resetMouse());

  /** Records every toggle event that reaches `target`. */
  function recordToggles(target: EventTarget) {
    const events: CustomEvent<{ open: boolean }>[] = [];
    target.addEventListener('workspace-header-toggle', (event) =>
      events.push(event as CustomEvent<{ open: boolean }>)
    );
    return events;
  }

  /** Clicks the header's title row with the real pointer. */
  async function clickTitle(header: CDSAIChatWorkspaceShellHeader) {
    const { x, y } = header.getBoundingClientRect();
    const { paddingLeft, paddingTop } = getComputedStyle(header);
    await sendMouse({
      type: 'click',
      position: [
        Math.round(x + parseFloat(paddingLeft) + 10),
        Math.round(y + parseFloat(paddingTop) + 10),
      ],
    });
  }

  /**
   * Clicks the title twice, to open and then close the header, waiting for an
   * event after each click. A second listener would run in the same dispatch,
   * so an extra event is recorded by the time the wait ends.
   */
  async function openAndClose(
    header: CDSAIChatWorkspaceShellHeader,
    events: CustomEvent[]
  ) {
    await clickTitle(header);
    await waitUntil(() => events.length > 0, 'opening fired no event');
    const afterOpen = events.length;
    await clickTitle(header);
    await waitUntil(() => events.length > afterOpen, 'closing fired no event');
  }

  const states = (events: CustomEvent<{ open: boolean }>[]) =>
    events.map((event) => event.detail);

  const mountHeader = (collapsible: boolean) =>
    fixture<CDSAIChatWorkspaceShellHeader>(html`
      <cds-aichat-workspace-shell-header
        title-text="Title"
        subtitle-text="Subtitle"
        ?collapsible=${collapsible}>
      </cds-aichat-workspace-shell-header>
    `);

  it('fires one bubbling, composed event per toggle when collapsible from the start', async () => {
    const header = await mountHeader(true);
    const events = recordToggles(header);

    await openAndClose(header, events);

    expect(states(events)).to.deep.equal([{ open: true }, { open: false }]);
    expect(events.every((event) => event.bubbles && event.composed)).to.be.true;
  });

  it('fires once per toggle when made collapsible after the first render', async () => {
    const header = await mountHeader(false);
    const events = recordToggles(header);

    header.collapsible = true;
    await header.updateComplete;
    await openAndClose(header, events);

    expect(states(events)).to.deep.equal([{ open: true }, { open: false }]);
  });

  it('fires once per toggle after collapsible is turned off and on again', async () => {
    const header = await mountHeader(true);
    const events = recordToggles(header);

    header.collapsible = false;
    await header.updateComplete;
    header.collapsible = true;
    await header.updateComplete;
    await openAndClose(header, events);

    expect(states(events)).to.deep.equal([{ open: true }, { open: false }]);
  });

  it('fires once per toggle after the header moves in the DOM', async () => {
    const header = await mountHeader(true);
    const newParent = await fixture<HTMLElement>(html`<div></div>`);
    const events = recordToggles(header);

    newParent.append(header);
    await header.updateComplete;
    await openAndClose(header, events);

    expect(states(events)).to.deep.equal([{ open: true }, { open: false }]);
  });

  it('fires once per toggle when auto-collapsible-header makes it collapsible', async () => {
    // Too short for the body, so the shell makes the header collapsible.
    const wrapper = await fixture<HTMLElement>(html`
      <div style="block-size: 120px">
        <cds-aichat-workspace-shell auto-collapsible-header>
          <cds-aichat-workspace-shell-header
            slot="header"
            title-text="Title"
            subtitle-text="Subtitle">
          </cds-aichat-workspace-shell-header>
        </cds-aichat-workspace-shell>
      </div>
    `);
    const header = wrapper.querySelector<CDSAIChatWorkspaceShellHeader>(
      'cds-aichat-workspace-shell-header'
    )!;
    const events = recordToggles(wrapper);

    await waitUntil(
      () => header.collapsible,
      'the shell never made the header collapsible'
    );
    await header.updateComplete;
    await openAndClose(header, events);

    expect(states(events)).to.deep.equal([{ open: true }, { open: false }]);
  });

  it('fires once per change when code sets open on the details element', async () => {
    const header = await mountHeader(true);
    const events = recordToggles(header);
    // The header has no public property for its open state.
    const details = header.shadowRoot!.querySelector('details')!;

    details.open = true;
    await waitUntil(() => events.length > 0, 'opening fired no event');
    details.open = false;
    await waitUntil(() => events.length > 1, 'closing fired no event');

    expect(states(events)).to.deep.equal([{ open: true }, { open: false }]);
  });
});
