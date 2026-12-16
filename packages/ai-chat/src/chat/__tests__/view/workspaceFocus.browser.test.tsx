/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import { ChatInstance, PageObjectId, PanelType } from '../../../aiChatEntry';
import {
  byTestId,
  contractElement,
  focusHostButton,
} from '../helpers/contract';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  isVisible,
  openChat,
} from '../helpers/browserFocus';

/**
 * Where focus goes while the workspace shows. Both `HOSTS` are too narrow to
 * show it beside the messages, so it covers them as a panel, and the input
 * beneath it can't take focus. The last case is wide enough to show it inline.
 */

focusSetup();

/** Puts one button in the workspace's slotted content, and opens it. */
async function openWorkspace(instance: ChatInstance) {
  const button = document.createElement('button');
  button.textContent = 'Workspace action';
  instance.writeableElements.workspacePanelElement.replaceChildren(button);
  await act(async () => {
    await instance.customPanels
      .getPanel(PanelType.WORKSPACE)
      .open({ title: 'Focus proof' });
  });
  await expect.poll(() => isVisible(button), FOCUS_WAIT).toBe(true);
  return button;
}

describe.each(HOSTS)('workspace focus on %s', (host) => {
  it('moves focus from the input into the workspace when it opens', async () => {
    const instance = await openChat(host, 'ltr');
    const button = await openWorkspace(instance);
    await expect.poll(() => hasFocus(button), FOCUS_WAIT).toBe(true);
  });

  it('requestFocus focuses into the open workspace and resolves true', async () => {
    const instance = await openChat(host, 'ltr');
    const button = await openWorkspace(instance);
    const pageControl = focusHostButton();
    let found: boolean;
    await act(async () => {
      found = await instance.requestFocus();
    });
    expect(found).toBe(true);
    expect(hasFocus(button)).toBe(true);
    expect(hasFocus(pageControl)).toBe(false);
  });

  it('requestFocus resolves false when the open workspace has nothing to focus', async () => {
    const instance = await openChat(host, 'ltr');
    const button = await openWorkspace(instance);
    button.remove();
    const pageControl = focusHostButton();
    let found: boolean;
    await act(async () => {
      found = await instance.requestFocus();
    });
    expect(found).toBe(false);
    expect(hasFocus(pageControl)).toBe(true);
  });
});

it('returns focus to the input when an inline workspace closes with focus inside it', async () => {
  await page.viewport(1600, 900);
  const { instance } = await contractElement('cds-aichat-custom-element', {
    properties: {
      launcher: { isOn: false },
      openChatByDefault: true,
      messaging: { skipWelcome: true },
    },
    attributes: { style: 'display: block; width: 1500px; height: 800px' },
  });
  const input = () => byTestId(PageObjectId.INPUT);
  await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
  const button = await openWorkspace(instance);
  // Beside the messages, opening it leaves focus in the input.
  expect(hasFocus(input())).toBe(true);
  button.focus();
  await act(async () => {
    await instance.customPanels.getPanel(PanelType.WORKSPACE).close();
  });
  await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
});
