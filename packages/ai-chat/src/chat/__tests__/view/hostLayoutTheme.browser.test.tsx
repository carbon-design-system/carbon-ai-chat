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
 * width of a preview card, the color a theme paints, and the art a color
 * scheme shows come from the browser's layout and cascade, which only a real
 * browser computes.
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import { commands, page, type Locator } from 'vitest/browser';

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
import { allByRole } from '../helpers/contract';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat';
import { untilCalled } from '../helpers/waits';
import enLanguagePack from '../../../languages/en.json';

const THEME_ACTION = 'Inspect the host theme';
const FIRST_COLOR = 'rgb(18, 52, 86)';
const SECOND_COLOR = 'rgb(101, 67, 33)';
const HOST_TOKENS = [
  '--cds-background',
  '--cds-button-primary',
  '--cds-syntax-definition-keyword',
];
const CARBON_STYLES = '../../node_modules/@carbon/styles/css/styles.css';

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
  /** The page's element around the chat, where a host sets its tokens. */
  wrapper: HTMLDivElement;
}

let wrapper: HTMLDivElement | undefined;
let carbonStyles: HTMLStyleElement | undefined;

/**
 * Mounts a float `ChatContainer` inside a wrapper element, open, with no
 * backend reply, and waits for the panel `ready` names.
 */
async function mount(
  initial: Partial<ChatContainerProps>,
  ready: string = PageObjectId.MAIN_PANEL
): Promise<Host> {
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
  wrapper = document.body.appendChild(document.createElement('div'));
  const view = render(tree(), { container: wrapper });
  await untilCalled(after);
  await expect.element(page.getByTestId(ready)).toBeVisible();
  return {
    instance,
    before,
    wrapper,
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

/** Loads Carbon's page CSS, which themes `:root` and each zone class. */
async function loadCarbonStyles() {
  carbonStyles = document.head.appendChild(document.createElement('style'));
  carbonStyles.textContent = await commands.readFile(CARBON_STYLES);
}

/** A custom property's computed value on `element`. */
function token(element: Element, name: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim();
}

/**
 * Which of the art's variants shows under `parent`: `light`, `dark`, or how
 * many show when that isn't exactly one. `isDark` tells the variants apart by
 * their drawing, not by class.
 */
function shownArt(
  parent: Element | null,
  isDark: (art: SVGSVGElement) => boolean
): string {
  const shown = Array.from(
    parent?.querySelectorAll<SVGSVGElement>(':scope > svg') ?? []
  ).filter((art) => getComputedStyle(art).display !== 'none');
  if (shown.length !== 1) {
    return `${shown.length} shown`;
  }
  return isDark(shown[0]) ? 'dark' : 'light';
}

// Only the dark disclaimer and error art draw a shadow at a quarter opacity.
const darkPanelArt = (art: SVGSVGElement) =>
  Boolean(art.querySelector('[opacity="0.25"]'));

function disclaimerArt() {
  return shownArt(deep('.cds-aichat--disclaimer__icon'), darkPanelArt);
}

function errorArt() {
  return shownArt(
    deep('.cds-aichat--catastrophic-error__error-text-container'),
    darkPanelArt
  );
}

/** The fill of the shown assistant avatar's dots. */
function avatarDots(): string {
  const avatar = deep('.cds-aichat--message__avatar--assistant');
  const shown = Array.from(
    avatar?.querySelectorAll<SVGSVGElement>(':scope > svg') ?? []
  ).filter((art) => getComputedStyle(art).display !== 'none');
  return shown.length === 1
    ? shown[0].querySelector('circle').getAttribute('fill')
    : `${shown.length} shown`;
}

/**
 * The expanded chat input's top border, which reads `--cds-border-subtle`
 * with no fallback of its own.
 */
function inputBorder(): string {
  return getComputedStyle(deep('.cds-aichat--input-container--expanded'))
    .borderBlockStart;
}

const DISCLAIMER: Partial<ChatContainerProps> = {
  openChatByDefault: true,
  disclaimer: { isOn: true, disclaimerHTML: '<p>Read these terms.</p>' },
};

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
  wrapper?.remove();
  wrapper = undefined;
  carbonStyles?.remove();
  carbonStyles = undefined;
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

    hostColors('#161616', '#654321');
    await expect.poll(() => paintedBackground(action)).toBe(SECOND_COLOR);

    await host.update({ header: { title: 'Inherited theme remains live' } });
    await expect
      .element(
        page
          .getByTestId(PageObjectId.CHAT_HEADER)
          .getByTestId(PageObjectId.HEADER_TITLE)
      )
      .toMatchTextContent(/^\s*Inherited theme remains live\s*$/);
    expect(paintedBackground(action)).toBe(SECOND_COLOR);
    expect(host.before).toHaveBeenCalledTimes(1);
    expect(host.before.mock.calls[0][0]).toBe(host.instance);
  });

  it('nothing polls or observes the page for a theme', async () => {
    const setInterval = vi.spyOn(window, 'setInterval');
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    const { instance } = await mount({ openChatByDefault: true });
    await act(() =>
      instance.messaging.addMessage({
        id: 'host-no-watcher',
        output: {
          generic: [
            { response_type: MessageResponseTypes.TEXT, text: 'Watched?' },
          ],
        },
      })
    );
    expect(setInterval.mock.calls.map(([, delay]) => delay)).not.toContain(
      1000
    );
    const observed = observe.mock.calls.map(([target]) => target);
    expect(observed).not.toContain(document.documentElement);
    expect(observed).not.toContain(document.head);
  });

  it("a code block follows the page's syntax tokens", async () => {
    document.documentElement.style.setProperty('--cds-aichat-width', '600px');
    hostColors('#161616', '#654321');
    document.documentElement.style.setProperty(
      '--cds-syntax-definition-keyword',
      'rgb(1, 2, 3)'
    );
    const { instance } = await mount({
      namespace: 'host-syntax-tokens',
      openChatByDefault: true,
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

describe('light and dark', () => {
  it('disclaimer art follows the color scheme', async () => {
    const host = await mount(DISCLAIMER, PageObjectId.DISCLAIMER_PANEL);
    const label = () => allByRole('img', enLanguagePack.disclaimer_icon_label);
    await expect.poll(disclaimerArt).toBe('light');
    expect(label()).toHaveLength(1);

    host.wrapper.style.setProperty('--cds-color-scheme', 'dark');
    await expect.poll(disclaimerArt).toBe('dark');
    expect(label()).toHaveLength(1);

    host.wrapper.style.removeProperty('--cds-color-scheme');
    await expect.poll(disclaimerArt).toBe('light');
  });

  it('assistant avatar follows the color scheme', async () => {
    const host = await mount({ aiEnabled: true, openChatByDefault: true });
    await act(() =>
      host.instance.messaging.addMessage({
        id: 'host-avatar',
        output: {
          generic: [
            { response_type: MessageResponseTypes.TEXT, text: 'Avatar' },
          ],
        },
      })
    );
    await expect.poll(avatarDots).toBe('#001d6c');

    host.wrapper.style.setProperty('--cds-color-scheme', 'dark');
    await expect.poll(avatarDots).toBe('#f4f4f4');
  });

  it('error art follows the color scheme', async () => {
    const host = await mount({ openChatByDefault: true });
    await act(async () => {
      host.instance.updateCatastrophicErrorPanel({
        isOpen: true,
        title: 'Theme error',
      });
    });
    await expect.poll(errorArt).toBe('light');

    host.wrapper.style.setProperty('--cds-color-scheme', 'dark');
    await expect.poll(errorArt).toBe('dark');

    host.wrapper.style.removeProperty('--cds-color-scheme');
    await expect.poll(errorArt).toBe('light');
  });

  it('the dark scrollbar follows the color scheme', async () => {
    const host = await mount({ openChatByDefault: true });
    const scrollbar = () =>
      getComputedStyle(deep('cds-aichat-shell')).scrollbarColor;
    await expect.poll(scrollbar).toBe('auto');

    host.wrapper.style.setProperty('--cds-color-scheme', 'dark');
    await expect.poll(scrollbar).not.toBe('auto');

    host.wrapper.style.removeProperty('--cds-color-scheme');
    await expect.poll(scrollbar).toBe('auto');
  });

  it('a floating chat inherits from where its element sits', async () => {
    await loadCarbonStyles();
    const host = await mount(DISCLAIMER, PageObjectId.DISCLAIMER_PANEL);
    host.wrapper.className = 'cds--g90';
    await expect.poll(disclaimerArt).toBe('dark');
    const shell = deep('cds-aichat-shell');
    expect(getComputedStyle(shell).position).not.toBe('static');
    expect(token(shell, '--cds-layer')).toBe(
      token(host.wrapper, '--cds-layer-01')
    );
  });
});

describe('layers', () => {
  it('the chat sets no layer of its own', async () => {
    await loadCarbonStyles();
    const host = await mount({ openChatByDefault: true });
    expect(deepQueryAll(document.body, 'cds-layer')).toEqual([]);

    const shell = deep('cds-aichat-shell');
    for (const zone of ['cds--white', 'cds--g90']) {
      host.wrapper.className = zone;
      expect({
        layer: token(shell, '--cds-layer'),
        field: token(shell, '--cds-field'),
      }).toEqual({
        layer: token(host.wrapper, '--cds-layer-01'),
        field: token(host.wrapper, '--cds-field-01'),
      });
    }
  });

  it('first-layer defaults with no Carbon CSS', async () => {
    await mount({ openChatByDefault: true, input: { expanded: true } });
    const shell = deep('cds-aichat-shell');
    expect({
      layer: token(shell, '--cds-layer'),
      field: token(shell, '--cds-field'),
      borderStrong: token(shell, '--cds-border-strong'),
      input: inputBorder(),
    }).toEqual({
      layer: '#f4f4f4',
      field: '#f4f4f4',
      borderStrong: '#8d8d8d',
      input: '1px solid rgb(224, 224, 224)',
    });
  });

  it("a host's first-layer tokens reach the chat", async () => {
    const host = await mount({
      openChatByDefault: true,
      input: { expanded: true },
    });
    host.wrapper.style.setProperty('--cds-field-01', '#00ff00');
    host.wrapper.style.setProperty('--cds-border-subtle-00', '#ff00ff');
    const shell = deep('cds-aichat-shell');
    expect({
      field: token(shell, '--cds-field'),
      input: inputBorder(),
    }).toEqual({ field: '#00ff00', input: '1px solid rgb(255, 0, 255)' });
  });

  it("the chat's layer values win over a host's contextual tokens", async () => {
    const host = await mount({
      openChatByDefault: true,
      input: { expanded: true },
    });
    host.wrapper.style.setProperty('--cds-field', '#00ff00');
    host.wrapper.style.setProperty('--cds-border-subtle', '#ff00ff');
    const shell = deep('cds-aichat-shell');
    expect({
      field: token(shell, '--cds-field'),
      input: inputBorder(),
    }).toEqual({ field: '#f4f4f4', input: '1px solid rgb(224, 224, 224)' });
  });
});
