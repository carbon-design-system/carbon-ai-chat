/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, nextFrame, waitUntil } from '@open-wc/testing';
import {
  resetMouse,
  sendKeys,
  sendMouse,
} from '../../../__tests__/browser/input.js';
import '../index.js';

describe('history delete focus restore', () => {
  it('delete panel _getFocusDetailForDeletedItem picks next row and selected state', async () => {
    const host = await fixture(html`
      <cds-aichat-history-shell>
        <cds-aichat-history-content>
          <cds-aichat-history-panel>
            <cds-aichat-history-panel-items>
              <cds-aichat-history-panel-menu expanded title="T">
                <cds-aichat-history-panel-item
                  id="a"
                  name="A"
                  selected></cds-aichat-history-panel-item>
                <cds-aichat-history-panel-item
                  id="b"
                  name="B"></cds-aichat-history-panel-item>
              </cds-aichat-history-panel-menu>
            </cds-aichat-history-panel-items>
          </cds-aichat-history-panel>
        </cds-aichat-history-content>
        <cds-aichat-history-delete-panel></cds-aichat-history-delete-panel>
      </cds-aichat-history-shell>
    `);

    const deletePanel = host.querySelector(
      'cds-aichat-history-delete-panel'
    ) as HTMLElement;
    const detail = (deletePanel as any)._getFocusDetailForDeletedItem('a');
    expect(detail.itemId).to.equal('a');
    expect(detail.nextItemId).to.equal('b');
    expect(detail.deletedItemWasSelected).to.be.true;
  });

  it('cds-aichat-history-shell dispatches history-item-selected on next item after delete', async () => {
    const shell = await fixture(html`
      <cds-aichat-history-shell>
        <cds-aichat-history-content>
          <cds-aichat-history-panel>
            <cds-aichat-history-panel-items>
              <cds-aichat-history-panel-menu expanded title="T">
                <cds-aichat-history-panel-item
                  id="first"
                  name="First"
                  selected></cds-aichat-history-panel-item>
                <cds-aichat-history-panel-item
                  id="second"
                  name="Second"></cds-aichat-history-panel-item>
              </cds-aichat-history-panel-menu>
            </cds-aichat-history-panel-items>
          </cds-aichat-history-panel>
        </cds-aichat-history-content>
        <cds-aichat-history-delete-panel
          item-id="first"></cds-aichat-history-delete-panel>
      </cds-aichat-history-shell>
    `);

    const deletePanel = shell.querySelector('cds-aichat-history-delete-panel')!;

    deletePanel.addEventListener('history-delete-confirm', () => {
      shell
        .querySelector(`cds-aichat-history-panel-item[id="first"]`)
        ?.remove();
    });

    let selectedDetail;
    const onSelected = (e: Event) => {
      selectedDetail = (e as CustomEvent).detail;
    };
    shell.addEventListener('history-item-selected', onSelected);

    const dangerBtn = deletePanel.shadowRoot?.querySelector(
      'cds-aichat-button[kind=danger]'
    ) as HTMLElement;
    expect(dangerBtn).to.exist;
    dangerBtn.click();

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });

    expect(selectedDetail?.itemId).to.equal('second');
    expect(selectedDetail?.itemName).to.equal('Second');

    shell.removeEventListener('history-item-selected', onSelected);
  });
});

describe('history panel item overflow menu positioning', () => {
  it('flips the overflow menu body upward when there is not enough space below', async () => {
    const createRect = (rect: Partial<DOMRect>): DOMRect =>
      ({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        toJSON: () => rect,
        ...rect,
      }) as DOMRect;

    const host = await fixture(html`
      <cds-aichat-history-content>
        <cds-aichat-history-panel-item
          id="with-menu"
          name="With menu"></cds-aichat-history-panel-item>
      </cds-aichat-history-content>
    `);
    const item = host.querySelector(
      'cds-aichat-history-panel-item'
    ) as HTMLElement & {
      actions: unknown[];
      updateComplete: Promise<boolean>;
      _adjustMenuPosition: () => void;
    };
    item.actions = [{ text: 'Delete' }, { text: 'Rename' }];
    await item.updateComplete;

    const overflowMenu = item.shadowRoot?.querySelector(
      'cds-overflow-menu'
    ) as HTMLElement;
    const overflowMenuBody = item.shadowRoot?.querySelector(
      'cds-overflow-menu-body'
    ) as HTMLElement;
    const flippedClass = 'cds-aichat--history-overflow-menu-body--flipped';

    host.getBoundingClientRect = () => createRect({ top: 0, bottom: 120 });
    overflowMenu.getBoundingClientRect = () =>
      createRect({ top: 80, bottom: 112 });
    overflowMenuBody.getBoundingClientRect = () => createRect({ height: 80 });

    item._adjustMenuPosition();

    expect(overflowMenuBody.classList.contains(flippedClass)).to.be.true;

    host.getBoundingClientRect = () => createRect({ top: 0, bottom: 240 });

    item._adjustMenuPosition();

    expect(overflowMenuBody.classList.contains(flippedClass)).to.be.false;
  });
});

describe('history panel item rename invalid state', () => {
  it('passes rename-invalid and rename-invalid-message through to the input element', async () => {
    const item = await fixture(html`
      <cds-aichat-history-panel-item
        id="item-1"
        name="My chat"
        rename></cds-aichat-history-panel-item>
    `);

    const panelItem = item as HTMLElement & {
      renameInvalid: boolean;
      renameInvalidMessage: string;
      updateComplete: Promise<boolean>;
    };

    panelItem.renameInvalid = true;
    panelItem.renameInvalidMessage = 'Title cannot exceed 75 characters.';
    await panelItem.updateComplete;

    const inputEl = panelItem.shadowRoot?.querySelector(
      'cds-aichat-history-panel-item-input'
    ) as HTMLElement & { invalid: boolean; invalidMessage: string };

    expect(inputEl).to.exist;
    expect(inputEl.invalid).to.be.true;
    expect(inputEl.invalidMessage).to.equal(
      'Title cannot exceed 75 characters.'
    );
  });
});

describe('history item list semantics', () => {
  it('gives panel and search item hosts the listitem role inside the menu list', async () => {
    const host = await fixture(html`
      <cds-aichat-history-panel>
        <cds-aichat-history-panel-items>
          <cds-aichat-history-panel-menu expanded title="Today">
            <cds-aichat-history-panel-item
              id="a"
              name="A"></cds-aichat-history-panel-item>
          </cds-aichat-history-panel-menu>
          <cds-aichat-history-panel-menu expanded title="Results">
            <cds-aichat-history-search-item
              id="b"
              name="B"
              date="Monday"></cds-aichat-history-search-item>
          </cds-aichat-history-panel-menu>
        </cds-aichat-history-panel-items>
      </cds-aichat-history-panel>
    `);
    const menus = Array.from(
      host.querySelectorAll('cds-aichat-history-panel-menu')
    ) as (HTMLElement & { updateComplete: Promise<boolean> })[];
    await Promise.all(menus.map((menu) => menu.updateComplete));

    for (const menu of menus) {
      const list = menu.shadowRoot!.querySelector('ul[part="menu-body"]')!;
      const slot = list.querySelector('slot')!;
      const children = slot.assignedElements();
      expect(children).to.have.length(1);
      for (const child of children) {
        expect(child.getAttribute('role'), child.localName).to.equal(
          'listitem'
        );
      }
    }
  });

  it('keeps a role the host already set', async () => {
    const host = await fixture(html`
      <div>
        <cds-aichat-history-panel-item
          role="none"
          name="A"></cds-aichat-history-panel-item>
        <cds-aichat-history-search-item
          role="none"
          name="B"></cds-aichat-history-search-item>
      </div>
    `);
    expect(
      host.querySelector('cds-aichat-history-panel-item')!.getAttribute('role')
    ).to.equal('none');
    expect(
      host.querySelector('cds-aichat-history-search-item')!.getAttribute('role')
    ).to.equal('none');
  });
});

describe('history panel item row', () => {
  async function setup() {
    const host = await fixture(html`
      <div style="width: 320px">
        <cds-aichat-history-panel-item
          id="a"
          name="A chat name long enough to need truncating before the menu"
          show-actions></cds-aichat-history-panel-item>
      </div>
    `);
    const item = host.querySelector(
      'cds-aichat-history-panel-item'
    ) as HTMLElement & {
      actions: unknown[];
      updateComplete: Promise<boolean>;
    };
    item.actions = [{ text: 'Rename' }, { text: 'Delete', delete: true }];
    await item.updateComplete;
    const row = item.shadowRoot!.querySelector(
      'button.cds--side-nav__link'
    ) as HTMLButtonElement;
    const name = item.shadowRoot!.querySelector('[part="name"]')!;
    const menu = item.shadowRoot!.querySelector(
      'cds-overflow-menu'
    ) as HTMLElement & { updateComplete: Promise<boolean> };
    await menu.updateComplete;
    const selections: Event[] = [];
    host.addEventListener('history-item-selected', (event) =>
      selections.push(event)
    );
    return { item, row, name, menu, selections };
  }

  it('keeps the overflow menu outside the row button', async () => {
    const { row, menu } = await setup();
    expect(menu).to.exist;
    expect(row.contains(menu)).to.be.false;
    expect(row.querySelector('slot, cds-overflow-menu')).to.be.null;
  });

  it('places the menu at the end of the row, clear of the name', async () => {
    const { row, name, menu } = await setup();
    const rowRect = row.getBoundingClientRect();
    const nameRect = name.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    expect(menuRect.right).to.be.at.most(rowRect.right);
    expect(menuRect.left).to.be.greaterThan(rowRect.left + rowRect.width / 2);
    expect(
      Math.abs(
        menuRect.top + menuRect.height / 2 - (rowRect.top + rowRect.height / 2)
      )
    ).to.be.lessThan(1);
    expect(nameRect.right).to.be.at.most(menuRect.left + 0.5);
  });

  it('ends the name where wider slotted actions start', async () => {
    const { item, row, name } = await setup();
    const actions = document.createElement('div');
    actions.slot = 'actions';
    actions.style.width = '120px';
    item.append(actions);
    await nextFrame();
    const actionsRect = actions.getBoundingClientRect();
    expect(actionsRect.width).to.equal(120);
    expect(actionsRect.right).to.be.at.most(row.getBoundingClientRect().right);
    expect(name.getBoundingClientRect().right).to.be.at.most(
      actionsRect.left + 0.5
    );
  });

  it('leaves the space after the actions to the row button', async () => {
    const { item, row, menu } = await setup();
    const { right } = row.getBoundingClientRect();
    const { top, height, right: menuRight } = menu.getBoundingClientRect();
    expect(menuRight).to.be.lessThan(right);
    expect(
      item.shadowRoot!.elementFromPoint(
        (menuRight + right) / 2,
        top + height / 2
      )
    ).to.equal(row);
  });

  it('tabs from the row to the menu trigger and selects the row on Enter', async () => {
    const { item, row, menu, selections } = await setup();
    row.focus();
    await sendKeys({ press: 'Enter' });
    expect(selections).to.have.length(1);
    await sendKeys({ press: 'Tab' });
    expect(item.shadowRoot!.activeElement === menu).to.be.true;
  });
});

type LitHost = HTMLElement & { updateComplete: Promise<boolean> };

async function settle(root: Element) {
  const hosts = [root, ...Array.from(root.querySelectorAll('*'))].filter(
    (el) => 'updateComplete' in el
  ) as LitHost[];
  await Promise.all(hosts.map((el) => el.updateComplete));
  await nextFrame();
}

function rowButton(item: Element) {
  return item.shadowRoot!.querySelector(
    'button.cds--side-nav__link'
  ) as HTMLButtonElement;
}

function isRowFocused(item: Element) {
  return item.shadowRoot!.activeElement === rowButton(item);
}

async function afterRepaint() {
  await nextFrame();
  await nextFrame();
  await nextFrame();
}

describe('history focus after rename', () => {
  async function setup() {
    const host = await fixture(html`
      <div>
        <button id="outside">Outside</button>
        <cds-aichat-history-panel-item
          id="a"
          name="My chat"
          show-actions></cds-aichat-history-panel-item>
      </div>
    `);
    const item = host.querySelector(
      'cds-aichat-history-panel-item'
    ) as LitHost & { actions: unknown[]; rename: boolean; name: string };
    item.actions = [{ text: 'Rename' }, { text: 'Delete', delete: true }];
    await item.updateComplete;
    rowButton(item).focus();
    item.rename = true;
    await item.updateComplete;
    const input = item.shadowRoot!.querySelector(
      'cds-aichat-history-panel-item-input'
    ) as LitHost;
    await input.updateComplete;
    await waitUntil(() => input.matches(':focus-within'));
    const outside = host.querySelector('#outside') as HTMLButtonElement;
    return { item, input, outside };
  }

  it('returns focus to the row button after Enter saves a rename', async () => {
    const { item, input } = await setup();
    // The input opens with its text selected; type after it instead.
    const field = input.shadowRoot!.querySelector('input')!;
    field.setSelectionRange(field.value.length, field.value.length);
    await sendKeys({ type: ' renamed' });
    await sendKeys({ press: 'Enter' });
    await item.updateComplete;
    await nextFrame();
    expect(item.rename).to.be.false;
    expect(item.name).to.equal('My chat renamed');
    expect(isRowFocused(item)).to.be.true;
  });

  it.each([
    ['Enter in the unchanged field', [], 'My chat'],
    ['Enter in the changed field', ['X'], 'X'],
    ['Enter on Cancel', ['X', 'Tab'], 'My chat'],
    ['Enter on Save', ['X', 'Tab', 'Tab'], 'X'],
  ])(
    'ends the rename without choosing the chat on %s',
    async (_name, keys, name) => {
      const { item } = await setup();
      let selections = 0;
      item.addEventListener('history-item-selected', () => selections++);
      for (const press of [...keys, 'Enter']) {
        await sendKeys({ press });
      }
      await item.updateComplete;
      await nextFrame();
      expect(item.rename).to.be.false;
      expect(item.name).to.equal(name);
      expect(selections).to.equal(0);
      expect(isRowFocused(item)).to.be.true;

      await sendKeys({ press: 'Enter' });
      expect(selections, 'Enter on the row').to.equal(1);
    }
  );

  it('ends the rename without choosing the chat when Enter is held down', async () => {
    const { item } = await setup();
    let selections = 0;
    item.addEventListener('history-item-selected', () => selections++);
    await sendKeys({ down: 'Enter' });
    await item.updateComplete;
    await nextFrame();
    expect(isRowFocused(item)).to.be.true;
    // The second press without a release is a repeat.
    await sendKeys({ down: 'Enter' });
    await sendKeys({ up: 'Enter' });
    expect(selections).to.equal(0);
  });

  it('keeps renaming when a drag from the field ends on the row', async () => {
    const { item, input } = await setup();
    let selections = 0;
    item.addEventListener('history-item-selected', () => selections++);
    const field = input
      .shadowRoot!.querySelector('input')!
      .getBoundingClientRect();
    const x = Math.round(field.left + field.width / 2);
    const middle = Math.round(field.top + field.height / 2);
    const edge = Math.round(item.getBoundingClientRect().bottom) - 1;
    expect(document.elementFromPoint(x, edge)).to.equal(item);
    await sendMouse({ type: 'move', position: [x, middle] });
    await sendMouse({ type: 'down' });
    await sendMouse({ type: 'move', position: [x, edge] });
    await sendMouse({ type: 'up' });
    await item.updateComplete;
    await nextFrame();
    expect(selections).to.equal(0);
    expect(item.rename).to.be.true;
    await resetMouse();
  });

  it.each(['cancel', 'save'])(
    'ends the rename without choosing the chat on a click on %s',
    async (action) => {
      const { item, input } = await setup();
      let selections = 0;
      item.addEventListener('history-item-selected', () => selections++);
      await sendKeys({ press: 'X' });
      const { left, top, width, height } = input
        .shadowRoot!.querySelector(`.rename-action--${action}`)!
        .getBoundingClientRect();
      await sendMouse({
        type: 'click',
        position: [Math.round(left + width / 2), Math.round(top + height / 2)],
      });
      await item.updateComplete;
      await nextFrame();
      expect(item.rename).to.be.false;
      expect(selections).to.equal(0);
      await resetMouse();
    }
  );

  it('keeps renaming when the user clicks in the field', async () => {
    const { item, input } = await setup();
    let selections = 0;
    item.addEventListener('history-item-selected', () => selections++);
    const { left, top, width, height } = input
      .shadowRoot!.querySelector('input')!
      .getBoundingClientRect();
    await sendMouse({
      type: 'click',
      position: [Math.round(left + width / 2), Math.round(top + height / 2)],
    });
    await item.updateComplete;
    await nextFrame();
    expect(selections).to.equal(0);
    expect(item.rename).to.be.true;
    expect(input.matches(':focus-within')).to.be.true;
    await resetMouse();
  });

  it('returns focus to the row button after Escape cancels a rename', async () => {
    const { item } = await setup();
    await sendKeys({ press: 'Escape' });
    await item.updateComplete;
    await nextFrame();
    expect(item.rename).to.be.false;
    expect(item.name).to.equal('My chat');
    expect(isRowFocused(item)).to.be.true;
  });

  it('leaves focus where the user moved it when the rename ends on blur', async () => {
    const { item, outside } = await setup();
    outside.focus();
    await item.updateComplete;
    await nextFrame();
    expect(item.rename).to.be.false;
    expect(document.activeElement === outside).to.be.true;
  });
});

describe('history overflow menu Escape inside the panel', () => {
  afterEach(() => resetMouse());

  // Without show-actions, the trigger shows only on hover, focus, or open.
  it('returns focus to the menu trigger', async () => {
    const host = await fixture(html`
      <cds-aichat-history-content style="display: block; height: 400px">
        <cds-aichat-history-panel aria-label="Chat history">
          <cds-aichat-history-panel-items>
            <cds-aichat-history-panel-menu expanded title="Today">
              <cds-aichat-history-panel-item
                id="a"
                name="A"></cds-aichat-history-panel-item>
            </cds-aichat-history-panel-menu>
          </cds-aichat-history-panel-items>
        </cds-aichat-history-panel>
      </cds-aichat-history-content>
    `);
    const item = host.querySelector(
      'cds-aichat-history-panel-item'
    ) as LitHost & {
      actions: unknown[];
    };
    item.actions = [{ text: 'Rename' }, { text: 'Delete', delete: true }];
    await settle(host);
    const menu = item.shadowRoot!.querySelector(
      'cds-overflow-menu'
    ) as LitHost & {
      open: boolean;
    };
    const body = menu.querySelector('cds-overflow-menu-body') as LitHost & {
      open: boolean;
    };
    const trigger = menu.shadowRoot!.querySelector('button')!;
    // Keep the pointer off the row so :hover can't show the trigger.
    await sendMouse({ type: 'move', position: [700, 550] });
    rowButton(item).focus();
    await sendKeys({ press: 'Tab' });
    expect(menu.shadowRoot!.activeElement === trigger).to.be.true;
    await sendKeys({ press: 'Enter' });
    await waitUntil(() => body.open && body.getBoundingClientRect().height > 0);
    await sendKeys({ press: 'Escape' });
    await afterRepaint();
    expect(menu.open).to.be.false;
    expect(item.shadowRoot!.activeElement === menu).to.be.true;
    expect(menu.shadowRoot!.activeElement === trigger).to.be.true;
  });
});

describe('history focus after delete', () => {
  async function setup(ids: string[], deleteId: string) {
    const shell = await fixture(html`
      <cds-aichat-history-shell>
        <cds-aichat-history-toolbar></cds-aichat-history-toolbar>
        <cds-aichat-history-content>
          <cds-aichat-history-panel aria-label="Chat history">
            <cds-aichat-history-panel-items>
              <cds-aichat-history-panel-menu expanded title="Today">
                ${ids.map(
                  (id) =>
                    html`<cds-aichat-history-panel-item
                      id=${id}
                      name=${`Chat ${id}`}></cds-aichat-history-panel-item>`
                )}
              </cds-aichat-history-panel-menu>
            </cds-aichat-history-panel-items>
          </cds-aichat-history-panel>
        </cds-aichat-history-content>
        <cds-aichat-history-delete-panel
          item-id=${deleteId}></cds-aichat-history-delete-panel>
      </cds-aichat-history-shell>
    `);
    await settle(shell);
    const panel = shell.querySelector(
      'cds-aichat-history-delete-panel'
    ) as LitHost;
    // Like an app would, hide the panel and drop the confirmed row.
    shell.addEventListener('history-delete-cancel', () => panel.remove());
    shell.addEventListener('history-delete-confirm', () => {
      shell.querySelector(`[id="${deleteId}"]`)?.remove();
      panel.remove();
    });
    await waitUntil(() => panel.matches(':focus-within'));
    const button = (kind: string) =>
      panel.shadowRoot!.querySelector(
        `cds-aichat-button[kind="${kind}"]`
      ) as HTMLElement;
    const item = (id: string) =>
      shell.querySelector(`cds-aichat-history-panel-item[id="${id}"]`)!;
    return { shell, button, item };
  }

  it('returns focus to the row after the delete is cancelled', async () => {
    const { button, item } = await setup(['a', 'b', 'c'], 'b');
    button('tertiary').click();
    await afterRepaint();
    expect(isRowFocused(item('b'))).to.be.true;
  });

  it('moves focus to the next row after the delete is confirmed', async () => {
    const { button, item } = await setup(['a', 'b', 'c'], 'b');
    button('danger').click();
    await afterRepaint();
    expect(isRowFocused(item('c'))).to.be.true;
  });

  it('leaves focus where the app put it after the delete is confirmed', async () => {
    const { shell, button, item } = await setup(['a', 'b', 'c'], 'b');
    const outside = document.createElement('button');
    document.body.append(outside);
    shell.addEventListener('history-delete-confirm', () => outside.focus());
    try {
      button('danger').click();
      await afterRepaint();
      expect(document.activeElement).to.equal(outside);
      expect(isRowFocused(item('c'))).to.be.false;
    } finally {
      outside.remove();
    }
  });

  it('moves focus to the toolbar after the last row is deleted', async () => {
    const { shell, button } = await setup(['a'], 'a');
    button('danger').click();
    await afterRepaint();
    const toolbar = shell.querySelector('cds-aichat-history-toolbar')!;
    expect(toolbar.matches(':focus-within')).to.be.true;
  });
});

describe('history row arrow keys', () => {
  async function setupPanel() {
    const host = await fixture(html`
      <cds-aichat-history-panel aria-label="Chat history">
        <cds-aichat-history-panel-items>
          <cds-aichat-history-panel-menu expanded title="Pinned">
            <cds-aichat-history-panel-item
              id="p1"
              name="Pinned"
              show-actions></cds-aichat-history-panel-item>
          </cds-aichat-history-panel-menu>
          <cds-aichat-history-panel-menu expanded title="Today">
            <cds-aichat-history-panel-item
              id="t1"
              name="Today one"
              show-actions></cds-aichat-history-panel-item>
            <cds-aichat-history-panel-item
              id="t2"
              name="Today two"
              show-actions></cds-aichat-history-panel-item>
          </cds-aichat-history-panel-menu>
          <cds-aichat-history-panel-menu title="Yesterday">
            <cds-aichat-history-panel-item
              id="y1"
              name="Hidden in a collapsed group"
              show-actions></cds-aichat-history-panel-item>
          </cds-aichat-history-panel-menu>
          <cds-aichat-history-panel-menu expanded title="Previous 7 days">
            <cds-aichat-history-panel-item
              id="w1"
              name="Last week"
              show-actions></cds-aichat-history-panel-item>
          </cds-aichat-history-panel-menu>
        </cds-aichat-history-panel-items>
      </cds-aichat-history-panel>
    `);
    const items = Array.from(
      host.querySelectorAll('cds-aichat-history-panel-item')
    ) as (LitHost & { actions: unknown[] })[];
    for (const item of items) {
      item.actions = [{ text: 'Rename' }, { text: 'Delete', delete: true }];
    }
    await settle(host);
    const item = (id: string) =>
      host.querySelector(`cds-aichat-history-panel-item[id="${id}"]`)!;
    const focusedId = () => items.find((entry) => isRowFocused(entry))?.id;
    return { item, focusedId };
  }

  it('moves between rows across groups, skips collapsed groups, and stops at the ends', async () => {
    const { item, focusedId } = await setupPanel();
    rowButton(item('p1')).focus();
    const steps = [
      ['ArrowDown', 't1'],
      ['ArrowDown', 't2'],
      ['ArrowDown', 'w1'],
      ['ArrowDown', 'w1'],
      ['ArrowUp', 't2'],
      ['Home', 'p1'],
      ['ArrowUp', 'p1'],
      ['End', 'w1'],
    ] as const;
    for (const [key, id] of steps) {
      await sendKeys({ press: key });
      expect(focusedId(), `${key} → ${id}`).to.equal(id);
    }
  });

  it('keeps Tab moving from a row to its menu trigger, and arrows only act on rows', async () => {
    const { item, focusedId } = await setupPanel();
    const t1 = item('t1');
    rowButton(t1).focus();
    await sendKeys({ press: 'Tab' });
    const menu = t1.shadowRoot!.querySelector('cds-overflow-menu')!;
    expect(t1.shadowRoot!.activeElement === menu).to.be.true;
    await sendKeys({ press: 'End' });
    expect(t1.shadowRoot!.activeElement === menu).to.be.true;
    expect(focusedId()).to.be.undefined;
  });

  it('moves between search result rows', async () => {
    const host = await fixture(html`
      <cds-aichat-history-panel aria-label="Search results">
        <cds-aichat-history-panel-items>
          <cds-aichat-history-panel-menu expanded title="Search results">
            <cds-aichat-history-search-item id="s1" date="Monday"
              >One</cds-aichat-history-search-item
            >
            <cds-aichat-history-search-item id="s2" date="Monday"
              >Two</cds-aichat-history-search-item
            >
            <cds-aichat-history-search-item id="s3" date="Monday"
              >Three</cds-aichat-history-search-item
            >
          </cds-aichat-history-panel-menu>
        </cds-aichat-history-panel-items>
      </cds-aichat-history-panel>
    `);
    await settle(host);
    const items = Array.from(
      host.querySelectorAll('cds-aichat-history-search-item')
    );
    const focusedId = () => items.find((entry) => isRowFocused(entry))?.id;
    rowButton(items[0]).focus();
    for (const [key, id] of [
      ['ArrowDown', 's2'],
      ['ArrowDown', 's3'],
      ['ArrowUp', 's2'],
      ['End', 's3'],
      ['Home', 's1'],
    ] as const) {
      await sendKeys({ press: key });
      expect(focusedId(), `${key} → ${id}`).to.equal(id);
    }
  });
});

describe('history panel with an open actions menu', () => {
  afterEach(() => resetMouse());

  it('keeps the open menu out of the list, so the list holds only list items', async () => {
    const host = await fixture(html`
      <cds-aichat-history-content style="display: block; height: 400px">
        <cds-aichat-history-panel aria-label="Chat history">
          <cds-aichat-history-panel-items>
            <cds-aichat-history-panel-menu expanded title="Today">
              <cds-aichat-history-panel-item
                id="a"
                name="A"></cds-aichat-history-panel-item>
            </cds-aichat-history-panel-menu>
            <cds-aichat-history-panel-menu expanded title="Yesterday">
              <cds-aichat-history-panel-item
                id="b"
                name="B"></cds-aichat-history-panel-item>
            </cds-aichat-history-panel-menu>
          </cds-aichat-history-panel-items>
        </cds-aichat-history-panel>
      </cds-aichat-history-content>
    `);
    const item = host.querySelector(
      'cds-aichat-history-panel-item'
    ) as LitHost & {
      actions: unknown[];
    };
    item.actions = [{ text: 'Rename' }, { text: 'Delete', delete: true }];
    await settle(host);
    await sendMouse({ type: 'move', position: [700, 550] });
    const menu = item.shadowRoot!.querySelector(
      'cds-overflow-menu'
    ) as LitHost & {
      open: boolean;
    };
    const body = menu.querySelector('cds-overflow-menu-body')!;
    rowButton(item).focus();
    await sendKeys({ press: 'Tab' });
    await sendKeys({ press: 'Enter' });
    await waitUntil(() => menu.open);
    const list = host.querySelector('cds-aichat-history-panel-items')!;
    expect(list.getAttribute('role')).to.equal('list');
    const roles = Array.from(list.children).map((child) =>
      child.getAttribute('role')
    );
    expect(roles).to.deep.equal(['listitem', 'listitem']);
    expect(body.closest('cds-aichat-history-panel')).to.exist;
    await sendKeys({ press: 'Escape' });
    await waitUntil(() => !menu.open);
  });
});
