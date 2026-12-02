/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect } from '@open-wc/testing';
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
