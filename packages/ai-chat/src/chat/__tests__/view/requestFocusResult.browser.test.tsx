/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import { PageObjectId } from '../../../aiChatEntry';
import { byTestId, focusHostButton } from '../helpers/contract';
import { deep, isVisible } from '../helpers/browserPanels';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  openChat,
} from '../helpers/browserFocus';

/**
 * What `requestFocus()` resolves to, checked in a real browser where focus
 * and the rich editor's deferred focus behave as on a page.
 */

focusSetup();

describe.each(HOSTS)('requestFocus on %s', (host) => {
  it('resolves true once the rich editor takes focus a frame later', async () => {
    const instance = await openChat(host, 'ltr');
    const editor = await act(async () => instance.input.getEditor());
    const outside = focusHostButton();
    expect(hasFocus(outside)).toBe(true);
    expect(await instance.requestFocus()).toBe(true);
    expect(editor.isFocused).toBe(true);
    expect(hasFocus(byTestId(PageObjectId.INPUT))).toBe(true);
  });

  it('leaves focus on a panel’s second control and resolves true', async () => {
    const instance = await openChat(host, 'ltr');
    const first = document.createElement('button');
    first.textContent = 'First action';
    const second = document.createElement('button');
    second.textContent = 'Second action';
    instance.writeableElements.customPanelElement.replaceChildren(
      first,
      second
    );
    await act(async () => {
      instance.customPanels.getPanel().open({ title: 'Focus proof' });
    });
    await expect.poll(() => hasFocus(first), FOCUS_WAIT).toBe(true);
    second.focus();
    expect(await instance.requestFocus()).toBe(true);
    expect(hasFocus(second)).toBe(true);
  });

  it('resolves true on the error panel’s Retry', async () => {
    const instance = await openChat(host, 'ltr');
    await act(async () => {
      instance.updateCatastrophicErrorPanel({ isOpen: true });
    });
    const retry = () =>
      deep<HTMLElement>('.cds-aichat--catastrophic-error__restart-button');
    await expect.poll(() => isVisible(retry()), FOCUS_WAIT).toBe(true);
    await expect.poll(() => hasFocus(retry()), FOCUS_WAIT).toBe(true);
    focusHostButton();
    expect(await instance.requestFocus()).toBe(true);
    expect(hasFocus(retry())).toBe(true);
  });
});
