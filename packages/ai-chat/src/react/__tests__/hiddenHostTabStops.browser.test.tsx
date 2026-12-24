/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A minimized chat on a host-placed element sizes the element to 0x0. With the
 * default `launcher` config, the built-in launcher stays on screen, since it
 * is fixed-position, and it is the one tab stop the chat leaves: Tab from a
 * page button before the chat reaches the launcher, then the button after.
 * With the launcher off, Tab skips the chat. The `hidden` attribute hides
 * the element whether the chat is open or closed. Nothing invisible takes
 * focus.
 * Only a real browser computes styles and moves focus.
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';

import '../../web-components/cds-aichat/index.js';
import { Chat } from '../Chat.js';
import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import type { PublicConfig } from '../../types/config/PublicConfig.js';
import { ViewType } from '../../types/instance/apiTypes.js';
import { PageObjectId } from '../../testing/PageObjectId.js';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';
import { untilCalled } from '../../chat/__tests__/helpers/waits.js';

const HIDDEN = 'cds-aichat--hidden';

/** The focused element, looking through open shadow roots. */
function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/** Whether `node` is `ancestor` or inside it, across shadow roots. */
function composedContains(ancestor: Element, node: Node | null): boolean {
  let current = node;
  while (current) {
    if (current === ancestor) {
      return true;
    }
    current = current.parentNode ?? (current as ShadowRoot).host ?? null;
  }
  return false;
}

/** Boots a chat open on `cds-aichat` or React `Chat`, sized by page CSS. */
async function boot(
  host: 'cds-aichat' | 'Chat',
  overrides: Partial<PublicConfig> = {}
) {
  let instance: ChatInstance;
  const ready = vi.fn();
  // The default launcher config, which shows the built-in launcher.
  const config = {
    ...createBaseConfig(),
    openChatByDefault: true,
    messaging: { skipWelcome: true, customSendMessage: async () => {} },
    onBeforeRender: (chat: ChatInstance) => {
      instance = chat;
    },
    onAfterRender: ready,
    ...overrides,
  };
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  if (host === 'cds-aichat') {
    const element = Object.assign(document.createElement('cds-aichat'), {
      ...config,
    });
    element.className = 'sized-chat';
    slot.appendChild(element);
  } else {
    render(<Chat className="sized-chat" {...config} />, { container: slot });
  }
  await untilCalled(ready);
  const element = slot.firstElementChild as HTMLElement;
  return { instance, element };
}

describe.each(['cds-aichat', 'Chat'] as const)(
  'a minimized chat on %s',
  (host) => {
    let style: HTMLStyleElement;
    let before: HTMLButtonElement;
    let after: HTMLButtonElement;

    beforeEach(() => {
      setupBeforeEach();
      style = document.createElement('style');
      style.textContent =
        '.sized-chat { display: block; inline-size: 400px; block-size: 500px; }';
      document.head.appendChild(style);
      before = document.createElement('button');
      before.textContent = 'Before the chat';
      after = document.createElement('button');
      after.textContent = 'After the chat';
    });

    afterEach(() => {
      before.remove();
      after.remove();
      style.remove();
      setupAfterEach();
    });

    it('keeps the built-in launcher visible as its one tab stop', async () => {
      const { instance, element } = await boot(host);
      document.body.prepend(before);
      document.body.append(after);
      await act(() => instance.changeView(ViewType.LAUNCHER));
      await vi.waitFor(() =>
        expect(element.classList.contains(HIDDEN)).toBe(true)
      );
      expect(element.getBoundingClientRect().width).toBe(0);

      const launcher = await vi.waitFor(() => {
        const found = deepQuerySelector(
          element.shadowRoot,
          `[data-testid="${PageObjectId.LAUNCHER}"]`
        ) as HTMLElement | null;
        expect(found?.getBoundingClientRect().width).toBeGreaterThan(0);
        return found;
      });
      expect(launcher.checkVisibility({ visibilityProperty: true })).toBe(true);

      before.focus();
      await userEvent.keyboard('{Tab}');
      expect(composedContains(launcher, deepActive())).toBe(true);
      await userEvent.keyboard('{Tab}');
      expect(deepActive()).toBe(after);
    });

    it('leaves no tab stop with the launcher off', async () => {
      const { instance, element } = await boot(host, {
        launcher: { isOn: false },
      });
      document.body.prepend(before);
      document.body.append(after);
      await act(() => instance.changeView(ViewType.LAUNCHER));
      await vi.waitFor(() =>
        expect(element.classList.contains(HIDDEN)).toBe(true)
      );

      before.focus();
      await userEvent.keyboard('{Tab}');
      expect(deepActive()).toBe(after);
    });

    it('hides the element with the hidden attribute, open or closed', async () => {
      const { instance, element } = await boot(host, {
        launcher: { isOn: false },
      });
      document.body.prepend(before);
      document.body.append(after);
      element.hidden = true;
      expect(getComputedStyle(element).display).toBe('none');
      before.focus();
      await userEvent.keyboard('{Tab}');
      expect(deepActive()).toBe(after);

      // The closed class forces `display: block`; the attribute still wins.
      await act(() => instance.changeView(ViewType.LAUNCHER));
      await vi.waitFor(() =>
        expect(element.classList.contains(HIDDEN)).toBe(true)
      );
      expect(getComputedStyle(element).display).toBe('none');
    });
  }
);
