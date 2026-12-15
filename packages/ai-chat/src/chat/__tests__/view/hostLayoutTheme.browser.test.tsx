/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Real message geometry and painted theme transitions in a React host. The
 * width of a preview card and the color a theme paints come from the
 * browser's layout and cascade, which only a real browser computes.
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import { page, type Locator } from 'vitest/browser';

import { ChatContainer } from '../../../react/ChatContainer';
import type { ChatContainerProps } from '../../../types/component/ChatContainer';
import type { ChatInstance } from '../../../types/instance/ChatInstance';
import {
  ButtonItemType,
  MessageResponseTypes,
  type MessageResponse,
} from '../../../types/messaging/Messages';
import { PageObjectId } from '../../../testing/PageObjectId';
import { deep } from '../helpers/browserPanels';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat';
import { untilCalled } from '../helpers/waits';

const THEME_ACTION = 'Inspect the host theme';
const FIRST_COLOR = 'rgb(18, 52, 86)';
const SECOND_COLOR = 'rgb(101, 67, 33)';
const HOST_TOKENS = [
  '--cds-background',
  '--cds-button-primary',
  '--cds-syntax-definition-keyword',
];

// The card shows the source's host name, so the long URL carries a long,
// unbroken host name as well as a long path. A browser breaks neither.
const LONG_SOURCE = `https://${Array.from({ length: 8 }, () =>
  'unbroken'.repeat(7)
).join('.')}.example/${'unbroken'.repeat(160)}`;

interface Host {
  instance: ChatInstance;
  before: ReturnType<typeof vi.fn>;
  /** Merges `next` into the props, as the demo's `setChatConfig` does. */
  update: (next: Partial<ChatContainerProps>) => Promise<void>;
}

/** Mounts a float `ChatContainer`, open, with no backend reply. */
async function mount(initial: Partial<ChatContainerProps>): Promise<Host> {
  let instance: ChatInstance;
  const before = vi.fn((chat: ChatInstance) => {
    instance = chat;
  });
  const after = vi.fn();
  let props: Partial<ChatContainerProps> = {
    ...createBaseConfig(),
    aiEnabled: false,
    messaging: { skipWelcome: true, customSendMessage: () => undefined },
    ...initial,
  };
  const tree = () => (
    <ChatContainer {...props} onBeforeRender={before} onAfterRender={after} />
  );
  const view = render(tree());
  await untilCalled(after);
  await expect.element(page.getByTestId(PageObjectId.MAIN_PANEL)).toBeVisible();
  return {
    instance,
    before,
    update: async (next) => {
      props = { ...props, ...next };
      await act(async () => {
        view.rerender(tree());
      });
      await expect.poll(() => instance.getState().status).toBe('ready');
      await expect
        .element(page.getByTestId(PageObjectId.MAIN_PANEL))
        .toBeVisible();
    },
  };
}

/** A box that has stopped moving for two frames. */
async function measuredBox(locator: Locator) {
  await expect.element(locator).toBeVisible();
  const element = locator.element();
  await document.fonts.ready;
  let box: DOMRect;
  await expect
    .poll(async () => {
      const first = element.getBoundingClientRect();
      for (let frame = 0; frame < 2; frame++) {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
      }
      const second = element.getBoundingClientRect();
      const stable =
        second.width > 0 &&
        second.height > 0 &&
        (['left', 'right', 'top', 'width', 'height'] as const).every(
          (key) => Math.abs(second[key] - first[key]) < 0.5
        );
      if (stable) {
        box = second;
      }
      return stable;
    })
    .toBe(true);
  return box;
}

function paintedBackground(locator: Locator): string {
  return getComputedStyle(locator.element()).backgroundColor;
}

/** Adds a URL button, whose fill is Carbon's `button-primary`. */
async function themeAction(instance: ChatInstance): Promise<Locator> {
  const response: MessageResponse = {
    id: 'host-theme-action',
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.BUTTON,
          button_type: ButtonItemType.URL,
          label: THEME_ACTION,
          url: `${location.origin}/owned-theme-action`,
        },
      ],
    },
  };
  await act(() => instance.messaging.addMessage(response));
  // The button's name repeats the label: its text plus its icon's label.
  const action = page.getByRole('button', {
    name: THEME_ACTION,
    exact: false,
  });
  await expect.element(action).toBeVisible();
  await expect
    .poll(() => paintedBackground(action))
    .not.toBe('rgba(0, 0, 0, 0)');
  return action;
}

/** Every element with `tagName` under `root`, through open shadow roots. */
function deepQueryAll(root: ParentNode, tagName: string): Element[] {
  const found: Element[] = [];
  root.querySelectorAll('*').forEach((element) => {
    if (element.localName === tagName) {
      found.push(element);
    }
    if (element.shadowRoot) {
      found.push(...deepQueryAll(element.shadowRoot, tagName));
    }
  });
  return found;
}

/** Sets the host page's own Carbon tokens on the document root. */
function hostColors(background: string, button: string) {
  document.documentElement.style.setProperty('--cds-background', background);
  document.documentElement.style.setProperty('--cds-button-primary', button);
}

beforeEach(async () => {
  setupBeforeEach();
  window.sessionStorage.clear();
  window.localStorage.clear();
  await page.viewport(1280, 900);
});

afterEach(async () => {
  setupAfterEach();
  [...HOST_TOKENS, '--cds-aichat-width'].forEach((token) =>
    document.documentElement.style.removeProperty(token)
  );
  window.sessionStorage.clear();
  window.localStorage.clear();
  await page.viewport(800, 600);
});

describe('host layout and theme', () => {
  it('a long iframe preview URL stays as contained as a short preview', async () => {
    document.documentElement.style.setProperty('--cds-aichat-width', '600px');
    const { instance } = await mount({ openChatByDefault: true });
    await act(() =>
      instance.messaging.addMessage({
        id: 'host-frame-contrast',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.IFRAME,
              title: 'Layout short frame',
              source: `${location.origin}/owned-frame`,
            },
            {
              response_type: MessageResponseTypes.IFRAME,
              title: 'Layout long frame',
              source: LONG_SOURCE,
            },
          ],
        },
      })
    );
    const short = await measuredBox(
      page.getByRole('button', { name: /Layout short frame/ })
    );
    const long = await measuredBox(
      page.getByRole('button', { name: /Layout long frame/ })
    );
    const panelLocator = page.getByTestId(PageObjectId.MAIN_PANEL);
    const panel = await measuredBox(panelLocator);
    expect(Math.abs(long.width - short.width)).toBeLessThanOrEqual(1);
    expect(long.left).toBeGreaterThanOrEqual(panel.left - 1);
    expect(long.right).toBeLessThanOrEqual(panel.right + 1);
    const panelElement = panelLocator.element();
    expect(panelElement.scrollWidth <= panelElement.clientWidth + 1).toBe(true);
  });

  it('an inherited theme stays live across a config update', async () => {
    hostColors('#ffffff', '#123456');
    const host = await mount({
      namespace: 'host-theme-inherit',
      openChatByDefault: true,
    });
    const action = await themeAction(host.instance);
    await expect.poll(() => paintedBackground(action)).toBe(FIRST_COLOR);

    // A dark host background, so the chat resolves a dark theme.
    hostColors('#161616', '#654321');
    await expect.poll(() => paintedBackground(action)).toBe(SECOND_COLOR);
    const container = () => deep('.cds-aichat--container--render');
    await expect
      .poll(() => container()?.classList.contains('cds-aichat--dark'))
      .toBe(true);
    const darkTheme = container().dataset.theme;
    expect(['g90', 'g100']).toContain(darkTheme);

    await host.update({ header: { title: 'Inherited theme remains live' } });
    await expect
      .element(
        page
          .getByTestId(PageObjectId.CHAT_HEADER)
          .getByTestId(PageObjectId.HEADER_TITLE)
      )
      .toMatchTextContent(/^\s*Inherited theme remains live\s*$/);
    // The update rebuilt the derived config. The host's background didn't change, so the theme watcher
    // won't resolve it again: the dark theme has to survive the rebuild.
    expect(container().dataset.theme).toBe(darkTheme);
    expect(container().classList.contains('cds-aichat--dark')).toBe(true);
    expect(paintedBackground(action)).toBe(SECOND_COLOR);
    expect(host.before).toHaveBeenCalledTimes(1);
    expect(host.before.mock.calls[0][0]).toBe(host.instance);
  });

  it("a code block follows the page's syntax tokens", async () => {
    hostColors('#161616', '#654321');
    document.documentElement.style.setProperty(
      '--cds-syntax-definition-keyword',
      'rgb(1, 2, 3)'
    );
    const { instance } = await mount({
      namespace: 'host-syntax-tokens',
      openChatByDefault: true,
      layout: { customProperties: { width: '600px' } },
    });
    await act(() =>
      instance.messaging.addMessage({
        id: 'host-syntax-code',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text: '```javascript\nconst answer = 42;\n```',
            },
          ],
        },
      })
    );
    const keywordColor = () => {
      const keyword = deepQueryAll(document.body, 'cds-aichat-code-snippet')
        .flatMap((snippet) =>
          Array.from(
            snippet.shadowRoot?.querySelectorAll('.cm-line span') ?? []
          )
        )
        .find((span) => span.textContent === 'const');
      return keyword ? getComputedStyle(keyword).color : undefined;
    };
    await expect.poll(keywordColor, { timeout: 10000 }).toBe('rgb(1, 2, 3)');
  });
});
