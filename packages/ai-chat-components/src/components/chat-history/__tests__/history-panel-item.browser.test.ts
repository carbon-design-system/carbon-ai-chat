/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, fixture, html, nextFrame, waitUntil } from '@open-wc/testing';
import {
  resetMouse,
  sendKeys,
  sendMouse,
} from '../../../__tests__/browser/input.js';
import '../src/history-panel-item.js';
import type HistoryPanelItem from '../src/history-panel-item.js';
import type OverflowMenu from '@carbon/web-components/es/components/overflow-menu/overflow-menu.js';
import type OverflowMenuBody from '@carbon/web-components/es/components/overflow-menu/overflow-menu-body.js';
import type OverflowMenuItem from '@carbon/web-components/es/components/overflow-menu/overflow-menu-item.js';

describe('history panel item actions', () => {
  afterEach(() => resetMouse());

  async function setup(
    actions: unknown[] = [
      { text: 'Rename' },
      { text: 'Delete', delete: true, divider: true, disabled: true },
      { text: 'Archive', disabled: false },
    ]
  ) {
    const host = await fixture<HTMLDivElement>(html`
      <div data-floating-menu-container style="width: 320px; height: 320px">
        <cds-aichat-history-panel-item
          id="chat-1"
          name="My chat"
          show-actions
          .actions=${actions}></cds-aichat-history-panel-item>
      </div>
    `);
    const item = host.querySelector(
      'cds-aichat-history-panel-item'
    ) as HistoryPanelItem;
    await item.updateComplete;
    const menu =
      item.shadowRoot!.querySelector<OverflowMenu>('cds-overflow-menu')!;
    const body = menu.querySelector<OverflowMenuBody>(
      'cds-overflow-menu-body'
    )!;
    const items = Array.from(
      body.querySelectorAll<OverflowMenuItem>('cds-overflow-menu-item')
    );
    await Promise.all([
      menu.updateComplete,
      body.updateComplete,
      ...items.map((entry) => entry.updateComplete),
    ]);
    const trigger =
      menu.shadowRoot!.querySelector<HTMLButtonElement>('button')!;
    const events: CustomEvent[] = [];
    const selections: Event[] = [];
    host.addEventListener('history-item-menu-action', (event) =>
      events.push(event as CustomEvent)
    );
    host.addEventListener('history-item-selected', (event) =>
      selections.push(event)
    );

    async function open() {
      trigger.focus();
      await sendKeys({ press: 'Enter' });
      await menu.updateComplete;
      await body.updateComplete;
      await waitUntil(
        () => body.open && body.getBoundingClientRect().height > 0
      );
    }

    return { host, item, menu, body, items, trigger, events, selections, open };
  }

  function button(item: OverflowMenuItem) {
    return item.shadowRoot!.querySelector<HTMLButtonElement>('button')!;
  }

  async function click(item: OverflowMenuItem) {
    const rect = button(item).getBoundingClientRect();
    await sendMouse({
      type: 'click',
      position: [
        Math.round(rect.x + rect.width / 2),
        Math.round(rect.y + rect.height / 2),
      ],
    });
  }

  it('renders the actions in order as a menu of menu items', async () => {
    const state = await setup();
    await state.open();
    expect(state.items.map((entry) => entry.textContent!.trim())).to.deep.equal(
      ['Rename', 'Delete', 'Archive']
    );
    expect(state.body.getAttribute('role')).to.equal('menu');
    expect(
      state.items.map((entry) => entry.getAttribute('role'))
    ).to.deep.equal(['menuitem', 'menuitem', 'menuitem']);
  });

  it('disables only the action whose disabled is true, and keeps it visible', async () => {
    const state = await setup();
    await state.open();
    // The default actions leave disabled out, set it to true, then to false.
    expect(state.items.map((entry) => entry.disabled)).to.deep.equal([
      false,
      true,
      false,
    ]);
    // Carbon's own button takes the click and the focus, so it must follow.
    expect(state.items.map((entry) => button(entry).disabled)).to.deep.equal([
      false,
      true,
      false,
    ]);
    expect(button(state.items[1]).tabIndex).to.equal(-1);
    expect(state.items[1].getBoundingClientRect().height).to.be.greaterThan(0);
  });

  it('marks only the delete action as danger', async () => {
    const state = await setup([
      { text: 'Rename', divider: true },
      { text: 'Delete', delete: true },
    ]);
    expect(state.items.map((entry) => !!entry.danger)).to.deep.equal([
      false,
      true,
    ]);
  });

  it('puts a divider only on the action that asks for one', async () => {
    const state = await setup([
      { text: 'Rename', divider: true },
      { text: 'Delete', delete: true },
    ]);
    expect(state.items.map((entry) => !!entry.divider)).to.deep.equal([
      true,
      false,
    ]);
  });

  it("puts an action's icon in the menu item's icon slot", async () => {
    const state = await setup([
      {
        text: 'Delete',
        icon: html`<svg slot="icon" aria-hidden="true"></svg>`,
      },
    ]);
    const icon = state.items[0].querySelector('svg')!;
    expect(icon.assignedSlot?.name).to.equal('icon');
  });

  for (const text of ['Rename', 'Delete', 'Archive']) {
    it(`emits the unchanged composed event for enabled ${text} on mouse click`, async () => {
      const state = await setup([{ text, delete: text === 'Delete' }]);
      await state.open();
      await click(state.items[0]);
      expect(state.events).to.have.length(1);
      expect(state.events[0].detail).to.deep.equal({
        action: text,
        itemId: 'chat-1',
        itemName: 'My chat',
        element: state.item,
      });
      expect(state.events[0].bubbles).to.be.true;
      expect(state.events[0].composed).to.be.true;
      expect(state.events[0].cancelable).to.be.false;
      expect(state.selections).to.have.length(0);
      await state.menu.updateComplete;
      expect(state.menu.open).to.be.false;
    });
  }

  it('blocks a real disabled Delete click and leaves Rename usable in the same menu', async () => {
    const state = await setup();
    await state.open();
    await click(state.items[1]);
    expect(state.events).to.have.length(0);
    expect(state.selections).to.have.length(0);
    // WebKit blurs the focused item on a disabled pointer click; Carbon closes on blur.
    if (!state.menu.open) {
      await state.open();
    }
    await click(state.items[0]);
    expect(state.events.map((event) => event.detail.action)).to.deep.equal([
      'Rename',
    ]);
  });

  for (const origin of ['host', 'shadow content']) {
    it(`blocks a composed synthetic click from disabled ${origin} without closing or selecting the row`, async () => {
      const state = await setup();
      await state.open();
      const target =
        origin === 'host'
          ? state.items[1]
          : button(state.items[1]).firstElementChild!;
      target.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          composed: true,
          cancelable: true,
        })
      );
      await state.menu.updateComplete;
      expect(state.events).to.have.length(0);
      expect(state.selections).to.have.length(0);
      expect(state.menu.open).to.be.true;
    });
  }

  for (const key of ['Enter', 'Space']) {
    it(`activates an enabled action once with real ${key} and closes the menu`, async () => {
      const state = await setup();
      await state.open();
      state.items[2].focus();
      await sendKeys({ press: key });
      expect(state.events.map((event) => event.detail.action)).to.deep.equal([
        'Archive',
      ]);
      await state.menu.updateComplete;
      expect(state.menu.open).to.be.false;
    });

    it(`blocks the direct ${key} dispatch path for disabled actions`, async () => {
      const state = await setup();
      await state.open();
      button(state.items[1]).dispatchEvent(
        new KeyboardEvent('keydown', {
          key: key === 'Space' ? ' ' : key,
          bubbles: true,
          composed: true,
          cancelable: true,
        })
      );
      await state.menu.updateComplete;
      expect(state.events).to.have.length(0);
      expect(state.selections).to.have.length(0);
      expect(state.menu.open).to.be.true;
    });

    it(`cannot focus or activate disabled Delete with real ${key}`, async () => {
      const state = await setup([
        { text: 'Delete', delete: true, disabled: true },
      ]);
      await state.open();
      state.trigger.blur();
      state.items[0].focus();
      expect(state.items[0].matches(':focus-within')).to.be.false;
      await sendKeys({ press: key });
      expect(state.events).to.have.length(0);
    });
  }

  // APG menu button pattern
  it('skips a disabled item on ArrowDown and ArrowUp', async () => {
    const state = await setup();
    await state.open();
    expect(state.items[0].matches(':focus-within')).to.be.true;
    await sendKeys({ press: 'ArrowDown' });
    expect(state.items[2].matches(':focus-within')).to.be.true;
    await sendKeys({ press: 'ArrowUp' });
    expect(state.items[0].matches(':focus-within')).to.be.true;
  });

  it('wraps from the first item to the last on ArrowUp, and back on ArrowDown', async () => {
    // Three enabled items, so a wrap and a step in the wrong direction differ.
    const state = await setup([
      { text: 'Rename' },
      { text: 'Archive' },
      { text: 'Delete' },
    ]);
    await state.open();
    expect(state.items[0].matches(':focus-within')).to.be.true;
    await sendKeys({ press: 'ArrowUp' });
    expect(state.items[2].matches(':focus-within')).to.be.true;
    await sendKeys({ press: 'ArrowDown' });
    expect(state.items[0].matches(':focus-within')).to.be.true;
  });

  it('closes on Escape and returns focus to the trigger without an action', async () => {
    const state = await setup();
    await state.open();
    expect(state.items[0].matches(':focus-within')).to.be.true;
    await sendKeys({ press: 'Escape' });
    await state.menu.updateComplete;
    await nextFrame();
    expect(state.menu.open).to.be.false;
    expect(state.body.open).to.be.false;
    expect(state.menu.shadowRoot!.activeElement === state.trigger).to.be.true;
    expect(state.events).to.have.length(0);
  });

  it('focuses the first enabled item when the first action is disabled', async () => {
    const state = await setup([
      { text: 'Delete', disabled: true },
      { text: 'Rename' },
    ]);
    await state.open();
    expect(state.items[1].matches(':focus-within')).to.be.true;
    await sendKeys({ press: 'Enter' });
    expect(state.events.map((event) => event.detail.action)).to.deep.equal([
      'Rename',
    ]);
  });

  describe('changing whether Delete is disabled', () => {
    async function setupDelete() {
      const state = await setup([
        { text: 'Rename' },
        { text: 'Delete', delete: true },
      ]);
      async function setDisabled(disabled: boolean) {
        state.item.actions = state.item.actions.map((action) => ({
          ...action,
          disabled: action.text === 'Delete' && disabled,
        }));
        await state.item.updateComplete;
        await state.items[1].updateComplete;
      }
      return { ...state, deleteItem: state.items[1], setDisabled };
    }

    /**
     * Sends a click and keys straight to the item. Real ones can't reach a
     * disabled item, which takes neither the pointer nor focus.
     */
    function activateDirectly(item: OverflowMenuItem) {
      item.click();
      for (const key of ['Enter', ' ']) {
        item.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, composed: true })
        );
      }
    }

    it('disables the same item in a closed menu and leaves focus on the trigger', async () => {
      const state = await setupDelete();
      state.trigger.focus();
      expect(state.deleteItem.disabled).to.be.false;

      await state.setDisabled(true);

      expect(
        state.body.querySelectorAll('cds-overflow-menu-item')[1] ===
          state.deleteItem
      ).to.be.true;
      expect(state.deleteItem.disabled).to.be.true;
      expect(button(state.deleteItem).disabled).to.be.true;
      expect(state.menu.open).to.be.false;
      expect(state.menu.shadowRoot!.activeElement === state.trigger).to.be.true;
      activateDirectly(state.deleteItem);
      expect(state.events).to.have.length(0);
    });

    it('enables the same item again in a closed menu and leaves focus on the trigger', async () => {
      const state = await setupDelete();
      state.trigger.focus();
      await state.setDisabled(true);
      expect(button(state.deleteItem).disabled).to.be.true;

      await state.setDisabled(false);

      expect(
        state.body.querySelectorAll('cds-overflow-menu-item')[1] ===
          state.deleteItem
      ).to.be.true;
      expect(state.deleteItem.disabled).to.be.false;
      expect(button(state.deleteItem).disabled).to.be.false;
      expect(state.menu.open).to.be.false;
      expect(state.menu.shadowRoot!.activeElement === state.trigger).to.be.true;
      await state.open();
      await click(state.deleteItem);
      expect(state.events.map((event) => event.detail.action)).to.deep.equal([
        'Delete',
      ]);
    });

    it('disables the same item in an open menu and leaves focus on the first item', async () => {
      const state = await setupDelete();
      await state.open();
      expect(state.items[0].matches(':focus-within')).to.be.true;
      expect(state.deleteItem.disabled).to.be.false;

      await state.setDisabled(true);

      expect(
        state.body.querySelectorAll('cds-overflow-menu-item')[1] ===
          state.deleteItem
      ).to.be.true;
      expect(state.deleteItem.disabled).to.be.true;
      expect(button(state.deleteItem).disabled).to.be.true;
      expect(state.menu.open).to.be.true;
      expect(state.items[0].matches(':focus-within')).to.be.true;
      activateDirectly(state.deleteItem);
      expect(state.events).to.have.length(0);
    });

    it('enables the same item again in an open menu and leaves focus on the first item', async () => {
      const state = await setupDelete();
      await state.open();
      await state.setDisabled(true);
      expect(button(state.deleteItem).disabled).to.be.true;

      await state.setDisabled(false);

      expect(
        state.body.querySelectorAll('cds-overflow-menu-item')[1] ===
          state.deleteItem
      ).to.be.true;
      expect(state.deleteItem.disabled).to.be.false;
      expect(button(state.deleteItem).disabled).to.be.false;
      expect(state.menu.open).to.be.true;
      expect(state.items[0].matches(':focus-within')).to.be.true;
      await click(state.deleteItem);
      expect(state.events.map((event) => event.detail.action)).to.deep.equal([
        'Delete',
      ]);
    });
  });

  it('can navigate away from a disabled item that receives a stale key event', async () => {
    const state = await setup();
    await state.open();
    state.items[1].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        composed: true,
      })
    );
    expect(state.items[2].matches(':focus-within')).to.be.true;
    expect(state.events).to.have.length(0);
  });

  it('can close an all-disabled menu with its trigger and tab away', async () => {
    const state = await setup([{ text: 'Delete', disabled: true }]);
    // Text inputs participate in WebKit's default Tab order on macOS.
    const nextControl = document.createElement('input');
    nextControl.setAttribute('aria-label', 'Next control');
    state.host.append(nextControl);
    const escapes: Event[] = [];
    state.host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        escapes.push(event);
      }
    });
    for (const key of ['Escape', 'Enter']) {
      await state.open();
      expect(
        state.menu.shadowRoot!.activeElement === state.trigger,
        `trigger retains focus when all actions are disabled (${key})`
      ).to.be.true;
      await sendKeys({ press: key });
      await state.menu.updateComplete;
      expect(state.menu.open).to.be.false;
    }
    expect(escapes).to.have.length(0);
    await sendKeys({ press: 'Escape' });
    expect(escapes).to.have.length(1);
    expect(escapes[0].defaultPrevented).to.be.false;
    await sendKeys({ press: 'Tab' });
    expect(
      document.activeElement === nextControl,
      `Tab moves to the next control; focused ${document.activeElement?.tagName}`
    ).to.be.true;
    expect(state.events).to.have.length(0);
  });

  it('returns focus to the trigger when the focused action is disabled, and allows it again after an update', async () => {
    const state = await setup([
      { text: 'Rename' },
      { text: 'Delete', delete: true },
    ]);
    await state.open();
    state.items[1].focus();
    expect(state.items[1].matches(':focus-within')).to.be.true;
    for (const disabled of [true, false]) {
      state.item.actions = state.item.actions.map((action) => ({
        ...action,
        disabled: action.text === 'Delete' && disabled,
      }));
      await state.item.updateComplete;
      await state.items[1].updateComplete;
      if (disabled) {
        await state.menu.updateComplete;
        await state.body.updateComplete;
        expect(state.menu.open).to.be.false;
        expect(state.body.open).to.be.false;
        expect(state.menu.shadowRoot!.activeElement === state.trigger).to.be
          .true;
        expect(state.item.shadowRoot!.activeElement === state.menu).to.be.true;
        expect(document.activeElement === state.item).to.be.true;
        state.items[1].click();
        state.items[1].dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            composed: true,
          })
        );
        expect(state.events).to.have.length(0);
      }
    }
    await state.open();
    state.items[1].focus();
    await sendKeys({ press: 'Enter' });
    expect(state.events.map((event) => event.detail.action)).to.deep.equal([
      'Delete',
    ]);
  });

  it('keeps Delete focused and the menu open when another action becomes disabled', async () => {
    const state = await setup([
      { text: 'Rename' },
      { text: 'Delete', delete: true },
    ]);
    await state.open();
    state.items[1].focus();
    expect(state.items[1].matches(':focus-within')).to.be.true;
    state.item.actions = state.item.actions.map((action) => ({
      ...action,
      disabled: action.text === 'Rename',
    }));
    await state.item.updateComplete;
    await Promise.all(state.items.map((entry) => entry.updateComplete));
    await state.menu.updateComplete;
    expect(state.menu.open).to.be.true;
    expect(state.items[1].matches(':focus-within')).to.be.true;
    expect(state.events).to.have.length(0);
  });

  it('tracks the focused action by its key when labels contain whitespace or icon text and actions reorder', async () => {
    const state = await setup([
      { text: 'Rename' },
      {
        text: ' Delete ',
        icon: html`<svg slot="icon" aria-hidden="true">
          <title>Delete action</title>
        </svg>`,
      },
    ]);
    await state.open();
    state.items[1].focus();
    expect(state.items[1].matches(':focus-within')).to.be.true;
    state.item.actions = state.item.actions
      .map((action) => ({ ...action, disabled: action.text === ' Delete ' }))
      .reverse();
    await state.item.updateComplete;
    await Promise.all(state.items.map((entry) => entry.updateComplete));
    await state.menu.updateComplete;
    expect(state.menu.open).to.be.false;
    expect(state.menu.shadowRoot!.activeElement === state.trigger).to.be.true;
    expect(document.activeElement === state.item).to.be.true;
    expect(state.events).to.have.length(0);
  });

  for (const focusTarget of ['trigger', 'another menu']) {
    it(`does not move focus from ${focusTarget} when no action in this menu is focused`, async () => {
      const state = await setup([{ text: 'Delete' }]);
      const other = await setup([{ text: 'Delete' }]);
      if (focusTarget === 'trigger') {
        state.trigger.focus();
      } else {
        await other.open();
        expect(other.items[0].matches(':focus-within')).to.be.true;
      }
      state.menu.open = true;
      state.item.actions = [{ ...state.item.actions[0], disabled: true }];
      await state.item.updateComplete;
      await state.items[0].updateComplete;
      await state.menu.updateComplete;
      await state.body.updateComplete;
      expect(state.menu.open).to.be.true;
      expect(state.items[0].disabled).to.be.true;
      if (focusTarget === 'trigger') {
        expect(state.menu.shadowRoot!.activeElement === state.trigger).to.be
          .true;
      } else {
        expect(other.menu.open).to.be.true;
        expect(other.items[0].matches(':focus-within')).to.be.true;
      }
      expect(state.events).to.have.length(0);
    });
  }
});
