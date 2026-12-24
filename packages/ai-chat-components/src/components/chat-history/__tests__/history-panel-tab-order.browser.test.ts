/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, nextFrame } from '@open-wc/testing';
import {
  resetMouse,
  sendKeys,
  sendMouse,
} from '../../../__tests__/browser/input.js';
import '../index.js';

type LitHost = HTMLElement & { updateComplete: Promise<boolean> };

// In this runner, WebKit moves focus out of the page when Tab or Shift+Tab
// leaves an overflow menu trigger, even with show-actions keeping it shown,
// so the trigger's hiding is not the cause. Chromium and Firefox check the
// steps that leave the trigger.
const isWebKit =
  navigator.userAgent.includes('AppleWebKit') &&
  !navigator.userAgent.includes('Chrome');

async function press(key: string) {
  await sendKeys({ press: key });
  await nextFrame();
}

describe('history row menu triggers in the tab order', () => {
  afterEach(() => resetMouse());

  async function setup(showActions = false) {
    const host = await fixture(html`
      <cds-aichat-history-content style="display: block; height: 400px">
        <cds-aichat-history-panel aria-label="Chat history">
          <cds-aichat-history-panel-items>
            <cds-aichat-history-panel-menu expanded title="Today">
              <cds-aichat-history-panel-item
                id="a"
                name="A"
                ?show-actions=${showActions}></cds-aichat-history-panel-item>
              <cds-aichat-history-panel-item
                id="b"
                name="B"
                ?show-actions=${showActions}></cds-aichat-history-panel-item>
            </cds-aichat-history-panel-menu>
            <cds-aichat-history-panel-menu title="Yesterday">
              <cds-aichat-history-panel-item
                id="c"
                name="C"
                ?show-actions=${showActions}></cds-aichat-history-panel-item>
            </cds-aichat-history-panel-menu>
          </cds-aichat-history-panel-items>
        </cds-aichat-history-panel>
      </cds-aichat-history-content>
    `);
    const items = Array.from(
      host.querySelectorAll('cds-aichat-history-panel-item')
    ) as (LitHost & { actions: unknown[] })[];
    for (const item of items) {
      item.actions = [{ text: 'Rename' }, { text: 'Delete', delete: true }];
    }
    await Promise.all(items.map((item) => item.updateComplete));
    await nextFrame();
    // Keep the pointer off the rows so :hover can't show a trigger.
    await sendMouse({ type: 'move', position: [700, 550] });
    const item = (id: string) => items.find((entry) => entry.id === id)!;
    const row = (id: string) =>
      item(id).shadowRoot!.querySelector(
        'button.cds--side-nav__link'
      ) as HTMLButtonElement;
    const menu = (id: string) =>
      item(id).shadowRoot!.querySelector('cds-overflow-menu') as HTMLElement;
    const isRowFocused = (id: string) =>
      item(id).shadowRoot!.activeElement === row(id);
    const isTriggerFocused = (id: string) =>
      item(id).shadowRoot!.activeElement === menu(id);
    return { row, menu, isRowFocused, isTriggerFocused };
  }

  it('moves row, trigger, next row with Tab', async () => {
    const { row, isRowFocused, isTriggerFocused } = await setup();
    row('a').focus();
    await press('Tab');
    expect(isTriggerFocused('a'), 'A trigger').to.be.true;
    if (isWebKit) {
      return;
    }
    await press('Tab');
    expect(isRowFocused('b'), 'B row').to.be.true;
  });

  it('moves next row, trigger, row with Shift+Tab', async () => {
    const { row, isRowFocused, isTriggerFocused } = await setup();
    row('b').focus();
    await press('Shift+Tab');
    expect(isTriggerFocused('a'), 'A trigger').to.be.true;
    if (isWebKit) {
      return;
    }
    await press('Shift+Tab');
    expect(isRowFocused('a'), 'A row').to.be.true;
  });

  it('shows a trigger that Shift+Tab focused', async () => {
    const { row, menu, isTriggerFocused } = await setup();
    expect(getComputedStyle(menu('a')).opacity).to.equal('0');
    row('b').focus();
    await press('Shift+Tab');
    expect(isTriggerFocused('a')).to.be.true;
    const style = getComputedStyle(menu('a'));
    expect(style.visibility).to.equal('visible');
    expect(style.opacity).to.equal('1');
  });

  for (const showActions of [false, true]) {
    it(`keeps triggers in a collapsed group out of the tab order (show-actions ${showActions})`, async () => {
      const { row, isRowFocused, isTriggerFocused } = await setup(showActions);
      row('b').focus();
      await press('Tab');
      expect(isTriggerFocused('b'), 'B trigger').to.be.true;
      await press('Tab');
      expect(isTriggerFocused('c')).to.be.false;
      expect(isRowFocused('c')).to.be.false;
    });
  }
});
