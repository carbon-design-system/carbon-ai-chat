/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';

import { ChatInstance, PageObjectId, PanelType } from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  byTestId,
  contractElement,
  focusHostButton,
} from '../helpers/contract';
import {
  deep,
  isVisible,
  mountPanelHost,
  type HostFramework,
  type HostLayout,
} from '../helpers/browserPanels';
import { emulateReducedMotion } from '../helpers/browserMedia';
import { FOCUS_WAIT, focusSetup, hasFocus } from '../helpers/browserFocus';

/**
 * Where focus goes when the history panel covers the chat, and when it closes.
 * The page fills the panel, so these cases fill it with the page's own buttons.
 */

const VIEW_CHATS = 'Focus view chats';

const MOUNTS = (['react', 'web-component'] as HostFramework[]).flatMap(
  (framework) =>
    (['float', 'sidebar'] as HostLayout[]).map((layout) => ({
      framework,
      layout,
    }))
);

focusSetup();

/** Mounts an open chat whose history panel holds a close and a row button. */
async function mountWithHistory(framework: HostFramework, layout: HostLayout) {
  const { instance } = await mountPanelHost(framework, layout, {
    history: { isOn: true },
    strings: { history_view_chats: VIEW_CHATS },
  });
  const close = document.createElement('button');
  close.textContent = 'Close chats';
  close.addEventListener('click', () => void historyPanel(instance).close());
  const row = document.createElement('button');
  row.textContent = 'An earlier chat';
  instance.writeableElements.historyPanelElement.append(close, row);
  await expect
    .poll(() => hasFocus(byTestId(PageObjectId.INPUT)), FOCUS_WAIT)
    .toBe(true);
  return { instance, close, row };
}

function historyPanel(instance: ChatInstance) {
  return instance.customPanels.getPanel(PanelType.HISTORY);
}

/** Resolves once a panel has finished opening, after the chat handled it. */
function untilPanelOpened(): Promise<void> {
  return new Promise((resolve) => {
    document.addEventListener('openend', () => resolve(), { once: true });
  });
}

/** Chooses "View chats" in the header menu, as a mouse user does. */
async function chooseViewChats() {
  await userEvent.click(byRole('button', 'Options'));
  const item = () =>
    allByRole('menuitem', VIEW_CHATS).find(isVisible) as HTMLElement;
  await expect.poll(() => Boolean(item()), FOCUS_WAIT).toBe(true);
  await userEvent.click(item());
}

describe.each(MOUNTS)('$framework $layout history panel', (mount) => {
  const setup = () => mountWithHistory(mount.framework, mount.layout);

  it('takes focus on its first control when "View chats" opens it', async () => {
    const { close } = await setup();
    await chooseViewChats();
    await expect.poll(() => hasFocus(close), FOCUS_WAIT).toBe(true);
  });

  it('returns focus to the input when its own control closes it', async () => {
    const { close } = await setup();
    await chooseViewChats();
    await expect.poll(() => hasFocus(close), FOCUS_WAIT).toBe(true);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => isVisible(close), FOCUS_WAIT).toBe(false);
    // The menu item that opened the panel is gone by now.
    await expect
      .poll(() => hasFocus(byTestId(PageObjectId.INPUT)), FOCUS_WAIT)
      .toBe(true);
  });

  it('takes focus when code opens it over the focused input', async () => {
    const { instance, close } = await setup();
    await act(() => historyPanel(instance).open());
    await expect.poll(() => hasFocus(close), FOCUS_WAIT).toBe(true);
  });

  it("leaves focus on the page's own button that opened it", async () => {
    const { instance, close } = await setup();
    const pageButton = focusHostButton();
    const opened = untilPanelOpened();
    await act(() => historyPanel(instance).open());
    await opened;
    expect(isVisible(close)).toBe(true);
    expect(hasFocus(pageButton)).toBe(true);
  });

  it('leaves focus on a control the page focused inside it', async () => {
    const { instance, row } = await setup();
    const panel = deep('cds-aichat-panel[data-panel-name="history"]');
    // The slide-in starts once the panel shows, before the chat moves focus.
    panel.addEventListener('animationstart', () => row.focus(), { once: true });
    const opened = untilPanelOpened();
    await act(() => historyPanel(instance).open());
    await opened;
    expect(hasFocus(row)).toBe(true);
  });
});

// With no slide-in, the panel opens before the browser drops the covered focus.
it('takes focus on its first control under reduced motion', async () => {
  await emulateReducedMotion('reduce');
  try {
    const { close } = await mountWithHistory('react', 'float');
    await chooseViewChats();
    await expect.poll(() => hasFocus(close), FOCUS_WAIT).toBe(true);
  } finally {
    await emulateReducedMotion(null);
  }
});

it('requestFocus focuses the input while history shows beside the chat', async () => {
  await page.viewport(1200, 700);
  const { instance } = await contractElement('cds-aichat-custom-element', {
    properties: {
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      history: { isOn: true },
    },
    attributes: { style: 'display: block; width: 1000px; height: 600px' },
  });
  const row = document.createElement('button');
  row.textContent = 'An earlier chat';
  instance.writeableElements.historyPanelElement.append(row);
  await expect.poll(() => isVisible(row), FOCUS_WAIT).toBe(true);
  expect(instance.getState().customPanels.history).toEqual({
    isOpen: true,
    isMobile: false,
  });
  row.focus();
  await act(async () => {
    instance.requestFocus();
  });
  await expect
    .poll(() => hasFocus(byTestId(PageObjectId.INPUT)), FOCUS_WAIT)
    .toBe(true);
});
