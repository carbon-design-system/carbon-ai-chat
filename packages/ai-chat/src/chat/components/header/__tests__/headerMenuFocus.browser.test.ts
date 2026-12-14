/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import { PageObjectId } from '../../../../aiChatEntry';
import {
  allByRole,
  byRole,
  byTestId,
} from '../../../__tests__/helpers/contract';
import {
  DIRECTIONS,
  HOSTS,
  FOCUS_WAIT,
  focusSetup,
  focusPath,
  hasFocus,
  isVisible,
  openChat,
} from '../../../__tests__/helpers/browserFocus';

focusSetup();

/** The text of the focused header menu item, or `null` when none has focus. */
function focusedMenuItemText(): string | null {
  const item = focusPath().find(
    (element) =>
      element.localName === 'cds-menu-item' ||
      element.localName === 'cds-overflow-menu-item' ||
      element.getAttribute('role') === 'menuitem'
  );
  // Carbon v12's `cds-menu-item` carries its text in the `label` attribute.
  return item
    ? item.getAttribute('label') || item.textContent?.trim() || null
    : null;
}

/** The header's overflow menu items, in order, once they show. */
function shownMenuItems(): HTMLElement[] {
  return ['Help', 'Documentation', 'Settings'].map(
    (name) => allByRole('menuitem', name).find(isVisible) ?? null
  );
}

for (const framework of HOSTS) {
  it(`${framework} header menu keys and focus return`, async () => {
    const instance = await openChat(
      framework,
      framework === 'react' ? 'ltr' : 'rtl',
      {
        strings: { ai_slug_label: 'Show information' },
        header: {
          title: 'Test Chat',
          menuOptions: [
            { text: 'Help', handler: vi.fn() },
            {
              text: 'Documentation',
              href: 'https://example.com',
              target: '_blank',
            },
            { text: 'Settings', handler: vi.fn() },
          ],
        },
      }
    );
    // The AI label's popover shows the page's explainability content.
    const explained = document.createElement('div');
    const heading = document.createElement('h2');
    heading.textContent = 'Name of feature';
    explained.append(heading);
    instance.writeableElements.explainabilityPopoverContent.append(explained);

    const options = byRole('button', 'Options');
    await userEvent.click(options);
    await expect
      .poll(() => shownMenuItems().every((item) => item !== null), FOCUS_WAIT)
      .toBe(true);
    const [help] = shownMenuItems();
    help.focus();
    expect(focusedMenuItemText()).toBe('Help');

    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(focusedMenuItemText, FOCUS_WAIT).toBe('Documentation');
    await userEvent.keyboard('{Escape}');
    await expect.poll(focusedMenuItemText, FOCUS_WAIT).toBeNull();
    // Escape returns focus to the overflow menu's own trigger.
    await expect.poll(() => hasFocus(options), FOCUS_WAIT).toBe(true);
    expect(document.documentElement.dir).toBe(
      framework === 'react' ? 'ltr' : 'rtl'
    );
    expect(document.querySelectorAll('cds-aichat-custom-element')).toHaveLength(
      framework === 'react' ? 0 : 1
    );

    const aiLabel = byRole('button', 'AI - Show information');
    aiLabel.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => isVisible(heading), FOCUS_WAIT).toBe(true);
    aiLabel.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => isVisible(heading), FOCUS_WAIT).toBe(false);

    const opener = byRole('button', 'Close the chat window');
    opener.focus();
    expect(hasFocus(opener)).toBe(true);
    const panel = instance.customPanels.getPanel();
    const panelButton = document.createElement('button');
    panelButton.textContent = 'Panel focus proof';
    panelButton.addEventListener('click', () => panel.close());
    instance.writeableElements.customPanelElement.appendChild(panelButton);
    await act(async () => {
      panel.open({ title: 'Header focus proof', disableAnimation: true });
    });
    await expect.poll(() => hasFocus(panelButton), FOCUS_WAIT).toBe(true);
    await userEvent.click(panelButton);
    await expect.poll(() => isVisible(panelButton), FOCUS_WAIT).toBe(false);
    // Closing the panel from its slotted content returns focus to its opener.
    await expect.poll(() => hasFocus(opener), FOCUS_WAIT).toBe(true);

    // Start from outside the header, so the header's own focus result shows.
    byTestId(PageObjectId.INPUT).focus();
    // No public API reaches the header's focus handle, so walk out from the
    // close button to the header view element, as the demo did.
    let node: Element | null = opener;
    let header: (HTMLElement & { requestFocus(): boolean }) | null = null;
    while (node && !header) {
      if (node.localName === 'cds-aichat-header-view') {
        header = node as HTMLElement & { requestFocus(): boolean };
      }
      const root = node.getRootNode();
      node =
        node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }
    expect(header).not.toBeNull();
    // Navigation comes first, so the header focuses the Options trigger
    // inside the overflow menu's shadow root and counts that as success.
    expect(header.requestFocus()).toBe(true);
    await expect.poll(() => hasFocus(options), FOCUS_WAIT).toBe(true);
  });
}

type OverflowMenu = HTMLElement & { updateComplete: Promise<boolean> };
type Menu = HTMLElement & { open: boolean };

/** The overflow menu the chat slots into its header's navigation slot. */
async function headerNavigationMenu() {
  const header = byTestId(PageObjectId.CHAT_HEADER);
  const overflowMenu = header.querySelector<OverflowMenu>(
    ':scope > [slot="navigation"] cds-overflow-menu'
  );
  await overflowMenu.updateComplete;
  const menu = overflowMenu.querySelector<Menu>(':scope > cds-menu');
  const trigger = overflowMenu.shadowRoot.querySelector('button');
  return { header, overflowMenu, menu, trigger };
}

/**
 * Waits for the navigation control (not its slotted wrapper, which the
 * toolbar stretches either way) to show, centered within 1px of the header
 * toolbar.
 */
async function expectCenteredInToolbar(header: HTMLElement, control: Element) {
  const toolbar = header.shadowRoot.querySelector('cds-aichat-toolbar');
  const center = (element: Element) => {
    const { top, height } = element.getBoundingClientRect();
    return top + height / 2;
  };
  await expect
    .poll(() => control.getBoundingClientRect().height, FOCUS_WAIT)
    .toBeGreaterThan(0);
  await expect
    .poll(() => Math.abs(center(control) - center(toolbar)), FOCUS_WAIT)
    .toBeLessThanOrEqual(1);
}

/** Opens the menu from its trigger and waits for its first item's focus. */
async function openMenu(
  trigger: HTMLElement,
  menu: Menu,
  first: HTMLElement
): Promise<void> {
  trigger.click();
  await expect.poll(() => menu.open && hasFocus(first), FOCUS_WAIT).toBe(true);
}

describe('header navigation menu', () => {
  it('composes the overflow menu the way Carbon v12 expects', async () => {
    await openChat('react', 'ltr', {
      header: {
        menuOptions: [
          { text: 'Settings', handler: vi.fn() },
          { text: 'Help', handler: vi.fn() },
        ],
      },
    });
    const { overflowMenu, menu } = await headerNavigationMenu();
    // In Carbon v12 the menu only opens off a direct `cds-menu` child.
    expect(menu).not.toBeNull();
    expect(overflowMenu.querySelector('cds-overflow-menu-body')).toBeNull();
    // `menu-alignment` is logical: Floating UI mirrors start and end against
    // the computed direction. The trigger sits at the header's inline start.
    expect(overflowMenu.getAttribute('menu-alignment')).toBe('bottom-start');
    expect(
      Array.from(menu.querySelectorAll('cds-menu-item')).map((item) =>
        item.getAttribute('label')
      )
    ).toEqual(['Settings', 'Help']);
  });

  it('skips a disabled option, wraps focus, and activates with Enter, Space, and a click', async () => {
    const first = vi.fn();
    const disabled = vi.fn();
    await openChat('react', 'ltr', {
      header: {
        menuOptions: [
          { text: 'First', handler: first },
          { text: 'Disabled', handler: disabled, disabled: true },
          { text: 'Last', handler: vi.fn() },
        ],
      },
    });
    const { menu, trigger } = await headerNavigationMenu();
    const items = Array.from(
      menu.querySelectorAll<HTMLElement>('cds-menu-item:not([disabled])')
    );
    expect(items).toHaveLength(2);
    await openMenu(trigger, menu, items[0]);
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(() => hasFocus(items[1]), FOCUS_WAIT).toBe(true);
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => hasFocus(items[0]), FOCUS_WAIT).toBe(true);
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => hasFocus(items[1]), FOCUS_WAIT).toBe(true);
    await userEvent.keyboard('{Escape}');
    await expect
      .poll(() => !menu.open && hasFocus(trigger), FOCUS_WAIT)
      .toBe(true);
    for (const key of ['{Enter}', ' ']) {
      await openMenu(trigger, menu, items[0]);
      await userEvent.keyboard(key);
      await expect
        .poll(() => !menu.open && hasFocus(trigger), FOCUS_WAIT)
        .toBe(true);
    }
    expect(first).toHaveBeenCalledTimes(2);

    await openMenu(trigger, menu, items[0]);
    await userEvent.click(
      menu.querySelector<HTMLElement>('cds-menu-item[disabled]'),
      { force: true }
    );
    expect(disabled).not.toHaveBeenCalled();
    expect(menu.open).toBe(true);
    await userEvent.click(items[0]);
    await expect
      .poll(() => !menu.open && hasFocus(trigger), FOCUS_WAIT)
      .toBe(true);
    expect(first).toHaveBeenCalledTimes(3);
  });

  for (const direction of DIRECTIONS) {
    it(`aligns the trigger, menu, and title tooltip in ${direction}`, async () => {
      await openChat('react', direction, {
        header: {
          title: 'Aligned title',
          menuOptions: [{ text: 'Settings', handler: vi.fn() }],
        },
      });
      const { header, overflowMenu } = await headerNavigationMenu();
      expect(overflowMenu.getAttribute('align')).toBe(
        direction === 'rtl' ? 'left' : 'right'
      );
      // A hand-rolled direction ternary here would double-flip the menu.
      expect(overflowMenu.getAttribute('menu-alignment')).toBe('bottom-start');
      expect(
        header.querySelector(':scope > [slot="title"]').getAttribute('align')
      ).toBe(direction === 'rtl' ? 'bottom-end' : 'bottom-start');
    });
  }

  it('centers the overflow navigation vertically in the header toolbar', async () => {
    await openChat('react', 'ltr', {
      header: { menuOptions: [{ text: 'Settings', handler: vi.fn() }] },
    });
    const { header, overflowMenu } = await headerNavigationMenu();
    await expectCenteredInToolbar(header, overflowMenu);
  });

  it('centers the back button vertically in the header toolbar', async () => {
    const instance = await openChat('react', 'ltr', {
      header: { title: 'Back button proof' },
      homescreen: { isOn: true, greeting: 'Home screen proof' },
    });
    // Sending leaves the home screen, so the header offers the way back.
    await act(() => instance.messaging.send('Leave home'));
    const header = byTestId(PageObjectId.CHAT_HEADER);
    const backButton = () =>
      header.querySelector(':scope > [slot="navigation"] cds-icon-button');
    await expect.poll(backButton, FOCUS_WAIT).not.toBeNull();
    await expectCenteredInToolbar(header, backButton());
  });

  it('rounds the overflow trigger with --cds-aichat-border-radius when the corner property is unset', async () => {
    await openChat('react', 'ltr', {
      header: { menuOptions: [{ text: 'Settings', handler: vi.fn() }] },
    });
    const { overflowMenu } = await headerNavigationMenu();
    const wrapper = overflowMenu.parentElement;
    wrapper.style.setProperty('--cds-aichat-border-radius', '12px');
    // `initial` leaves the per-corner property unset, so its fallback applies.
    wrapper.style.setProperty(
      '--cds-aichat-border-radius-start-start',
      'initial'
    );
    // calc(12px - 1px)
    expect(getComputedStyle(overflowMenu).borderStartStartRadius).toBe('11px');
  });
});
