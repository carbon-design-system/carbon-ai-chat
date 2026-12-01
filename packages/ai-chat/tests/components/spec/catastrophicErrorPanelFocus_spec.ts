/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import type { ChatInstance } from '../../../src/types/instance/ChatInstance';
import { getDeepActiveElement } from '../../../src/chat/utils/domUtils';
import {
  createBaseConfig,
  getChatShadowRoot,
  renderChatAndGetInstance,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

const TITLE = 'Service unavailable';
const BODY = 'Try again **later**.';
// The announcer joins each rendered text node with a space, so the bold word splits from its period.
const SPOKEN = 'Service unavailable Try again later .';

interface ErrorPanelChat {
  instance: ChatInstance;
  root: ShadowRoot;
  input: HTMLElement;
  /** Every text written to the chat's live regions, prefixed with its politeness. */
  said: string[];
}

async function bootChat(): Promise<ErrorPanelChat> {
  const config = createBaseConfig();
  config.openChatByDefault = true;
  const instance = await renderChatAndGetInstance(config);
  const root = getChatShadowRoot();
  const input = root.querySelector<HTMLElement>('[data-testid="input_field"]');
  expect(input).toBeTruthy();
  input.focus();
  await waitFor(() => expect(getDeepActiveElement()).toBe(input));

  const said: string[] = [];
  root
    .querySelectorAll<HTMLElement>('.cds-aichat--aria-announcer [aria-live]')
    .forEach((region) => {
      new MutationObserver(() => {
        const text = region.textContent?.trim();
        if (text) {
          said.push(`${region.getAttribute('aria-live')}: ${text}`);
        }
      }).observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });

  return { instance, root, input, said };
}

function errorPanel(root: ShadowRoot): HTMLElement {
  return root.querySelector<HTMLElement>('.cds-aichat--catastrophic-error');
}

function isInside(container: Element, node: Node | null): boolean {
  let current: Node | null = node;
  while (current) {
    if (current === container) {
      return true;
    }
    current =
      current.parentNode instanceof ShadowRoot
        ? current.parentNode.host
        : current.parentNode;
  }
  return false;
}

describe('catastrophic error panel focus and announcement', () => {
  beforeEach(() => {
    setupBeforeEach();
    window.sessionStorage.clear();
    // jsdom has no layout; tabbable requires a rendered rectangle to find Retry.
    const rectangle = document.body.getBoundingClientRect();
    jest
      .spyOn(HTMLElement.prototype, 'getClientRects')
      .mockReturnValue(Object.assign([rectangle], { item: () => rectangle }));
  });
  afterEach(() => {
    jest.restoreAllMocks();
    setupAfterEach();
  });

  it('moves focus to Retry on open and back to the covered control on close', async () => {
    const { instance, root, input } = await bootChat();

    act(() => {
      instance.updateCatastrophicErrorPanel({
        isOpen: true,
        title: TITLE,
        bodyText: BODY,
      });
    });

    const retry = await waitFor(() => {
      const button = errorPanel(root).querySelector(
        '.cds-aichat--catastrophic-error__restart-button'
      );
      expect(button).toBeTruthy();
      expect(isInside(button, getDeepActiveElement())).toBe(true);
      return button;
    });
    expect(retry).toBeTruthy();

    act(() => {
      instance.updateCatastrophicErrorPanel({ isOpen: false });
    });

    await waitFor(() => expect(getDeepActiveElement()).toBe(input));
  });

  it('moves focus to the heading when the retry button is hidden', async () => {
    const { instance, root } = await bootChat();

    act(() => {
      instance.updateCatastrophicErrorPanel({
        isOpen: true,
        title: TITLE,
        bodyText: BODY,
        hideRetryButton: true,
      });
    });

    await waitFor(() =>
      expect(getDeepActiveElement()).toBe(
        errorPanel(root).querySelector(
          '.cds-aichat--catastrophic-error__error-heading'
        )
      )
    );
  });

  it('announces the rendered title and body once, assertively', async () => {
    const { instance, said } = await bootChat();

    act(() => {
      instance.updateCatastrophicErrorPanel({
        isOpen: true,
        title: TITLE,
        bodyText: BODY,
      });
    });

    await waitFor(() => expect(said).toContain(`assertive: ${SPOKEN}`));
    // Give any second announcement time to land before counting.
    await new Promise((resolve) => {
      setTimeout(resolve, 600);
    });
    expect(said.filter((text) => text.includes(TITLE))).toEqual([
      `assertive: ${SPOKEN}`,
    ]);
  });
});
