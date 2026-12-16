/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { ChatContainer } from '../../../src/react/ChatContainer';
import type { PublicConfig } from '../../../src/types/config/PublicConfig';
import type { ChatInstance } from '../../../src/types/instance/ChatInstance';
import { ViewType } from '../../../src/types/instance/apiTypes';
import { getDeepActiveElement } from '../../../src/chat/utils/domUtils';
import {
  createBaseConfig,
  getChatShadowRoot,
  mockCustomSendMessage,
  renderChatAndGetInstance,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

let mockIsMobile = false;
jest.mock('../../../src/chat/utils/browserUtils', () => ({
  ...jest.requireActual('../../../src/chat/utils/browserUtils'),
  get IS_MOBILE() {
    return mockIsMobile;
  },
}));

const TITLE = 'Service unavailable';
const BODY = 'Try again **later**.';
// The announcer joins each rendered text node with a space, so the bold word splits from its period.
const SPOKEN_BODY = 'Try again later .';
const SPOKEN = `Service unavailable ${SPOKEN_BODY}`;

interface ErrorPanelChat {
  instance: ChatInstance;
  root: ShadowRoot;
  input: HTMLElement;
  /** Every text written to the chat's live regions, prefixed with its politeness. */
  said: string[];
}

async function bootChat(config: PublicConfig = {}): Promise<ErrorPanelChat> {
  const instance = await renderChatAndGetInstance({
    ...createBaseConfig(),
    openChatByDefault: true,
    ...config,
  });
  const root = getChatShadowRoot();
  const input = getInput(root);
  input.focus();
  await waitFor(() => expect(getDeepActiveElement()).toBe(input));
  return { instance, root, input, said: listen(root) };
}

interface PageLoadChat {
  instance: ChatInstance;
  root: ShadowRoot;
  said: string[];
}

/**
 * Boots the chat the way a host page does, so `beforeRender` runs before the shell renders. Resolves once the initial
 * view change is done, an open window has hydrated, and the focus work after it has run.
 */
async function bootChatOnPageLoad(
  config: PublicConfig,
  beforeRender?: (instance: ChatInstance) => void
): Promise<PageLoadChat> {
  let instance: ChatInstance | null = null;
  let said: string[] = [];
  render(
    React.createElement(ChatContainer, {
      ...createBaseConfig(),
      ...config,
      onBeforeRender: (chatInstance: ChatInstance) => {
        instance = chatInstance;
        said = listen(getChatShadowRoot());
        beforeRender?.(chatInstance);
      },
    })
  );
  await waitFor(
    () => {
      const state = instance?.serviceManager.store.getState();
      expect(state?.initialViewChangeComplete).toBe(true);
      expect(
        state.isHydrated ||
          !state.persistedToBrowserStorage.viewState.mainWindow
      ).toBe(true);
    },
    { timeout: 5000 }
  );
  await settle();
  return { instance, root: getChatShadowRoot(), said };
}

/** Gives pending animation frames and panel animation fallbacks time to run. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 600);
    });
  });
}

function getInput(root: ShadowRoot): HTMLElement {
  const input = root.querySelector<HTMLElement>('[data-testid="input_field"]');
  expect(input).toBeTruthy();
  return input;
}

/**
 * Records every text written to the chat's live regions, prefixed with its politeness. Watches the whole root, so it
 * also hears regions that render after it starts.
 */
function listen(root: ShadowRoot): string[] {
  const said: string[] = [];
  new MutationObserver((records) => {
    const regions = new Set<Element>();
    records.forEach(({ target }) => {
      const element = target instanceof Element ? target : target.parentElement;
      const region = element?.closest(
        '.cds-aichat--aria-announcer [aria-live]'
      );
      if (region) {
        regions.add(region);
      }
    });
    regions.forEach((region) => {
      const text = region.textContent?.trim();
      if (text) {
        said.push(`${region.getAttribute('aria-live')}: ${text}`);
      }
    });
  }).observe(root, { childList: true, characterData: true, subtree: true });
  return said;
}

function openErrorPanel(instance: ChatInstance, hideRetryButton = false) {
  instance.updateCatastrophicErrorPanel({
    isOpen: true,
    title: TITLE,
    bodyText: BODY,
    hideRetryButton,
  });
}

function getRetry(root: ShadowRoot): Element {
  return errorPanel(root).querySelector(
    '.cds-aichat--catastrophic-error__restart-button'
  );
}

function getBody(root: ShadowRoot): Element {
  return errorPanel(root).querySelector(
    '.cds-aichat--catastrophic-error__error-body'
  );
}

/** The native button inside Retry's shadow root, the element that takes focus. */
async function getRetryButton(root: ShadowRoot): Promise<HTMLButtonElement> {
  const retry = getRetry(root) as Element & {
    updateComplete?: Promise<unknown>;
  };
  await retry.updateComplete;
  return retry.shadowRoot.querySelector('button');
}

function getHeading(root: ShadowRoot): Element {
  return errorPanel(root).querySelector(
    '.cds-aichat--catastrophic-error__error-heading'
  );
}

/**
 * Holds hydration until the shell has rendered, the order a slow history load gives, then runs `whileHydrating`.
 * With no history, hydration then sends the welcome request.
 */
function historyAfterShellRenders(
  whileHydrating?: (instance: ChatInstance) => void
): PublicConfig['messaging'] {
  return {
    ...createBaseConfig().messaging,
    customLoadHistory: async (instance) => {
      await waitFor(() => expect(errorPanel(getChatShadowRoot())).toBeTruthy());
      whileHydrating?.(instance);
      return [];
    },
  };
}

/** The dialog inside the error panel's `cds-aichat-panel` shadow root. */
function getErrorDialog(root: ShadowRoot): Element & {
  ariaLabelledByElements?: Element[] | null;
  ariaDescribedByElements?: Element[] | null;
} {
  let panel = errorPanel(root).parentElement;
  while (panel && !panel.shadowRoot?.querySelector('[role="dialog"]')) {
    panel = panel.parentElement;
  }
  return panel.shadowRoot.querySelector('[role="dialog"]');
}

/** Waits long enough for a debounced announcement to land, then returns what mentions the error title. */
async function errorAnnouncements(said: string[]): Promise<string[]> {
  await settle();
  return said.filter((text) => text.includes(TITLE));
}

/** A control on the host page, outside the chat. */
function focusPageButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = 'Page control';
  document.body.appendChild(button);
  button.focus();
  expect(document.activeElement).toBe(button);
  return button;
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

/** Whether the element sits in the chat's hidden layer, following shadow roots to their hosts. */
function isInHiddenWindow(element: Element): boolean {
  let current: Node | null = element;
  while (current) {
    if (
      current instanceof Element &&
      current.classList.contains('cds-aichat--widget__layer--hidden')
    ) {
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
    // jsdom has no layout; tabbable requires a rendered rectangle to find Retry. A closed window is hidden with
    // display: none, which renders no rectangle, so nothing in it can take focus until it shows.
    const rectangle = document.body.getBoundingClientRect();
    jest
      .spyOn(HTMLElement.prototype, 'getClientRects')
      .mockImplementation(function getClientRects(this: HTMLElement) {
        const rectangles = isInHiddenWindow(this) ? [] : [rectangle];
        return Object.assign(rectangles, {
          item: (index: number) => rectangles[index] ?? null,
        }) as unknown as DOMRectList;
      });
  });
  afterEach(() => {
    mockIsMobile = false;
    jest.restoreAllMocks();
    setupAfterEach();
  });

  describe.each([true, false])(
    'after the chat opens, with shouldTakeFocusIfOpensAutomatically %s',
    (shouldTakeFocusIfOpensAutomatically) => {
      it('moves focus to Retry on open and back to the covered control on close', async () => {
        const { instance, root, input } = await bootChat({
          shouldTakeFocusIfOpensAutomatically,
        });

        act(() => openErrorPanel(instance));

        await waitFor(() =>
          expect(isInside(getRetry(root), getDeepActiveElement())).toBe(true)
        );

        act(() => {
          instance.updateCatastrophicErrorPanel({ isOpen: false });
        });

        await waitFor(() => expect(getDeepActiveElement()).toBe(input));
      });

      it('moves focus to the body text when the retry button is hidden, and back on close', async () => {
        const { instance, root, input } = await bootChat({
          shouldTakeFocusIfOpensAutomatically,
        });

        act(() => openErrorPanel(instance, true));

        await waitFor(() => expect(getDeepActiveElement()).toBe(getBody(root)));
        expect(getBody(root).getAttribute('tabindex')).toBe('-1');

        act(() => {
          instance.updateCatastrophicErrorPanel({ isOpen: false });
        });

        await waitFor(() => expect(getDeepActiveElement()).toBe(input));
      });

      it('moves focus to the open error panel when the user opens the chat', async () => {
        const { instance, root } = await bootChatOnPageLoad({
          openChatByDefault: false,
          shouldTakeFocusIfOpensAutomatically,
        });
        act(() => openErrorPanel(instance));
        await settle();
        focusPageButton();

        await act(async () => {
          await instance.changeView(ViewType.MAIN_WINDOW);
        });

        await waitFor(() =>
          expect(isInside(getRetry(root), getDeepActiveElement())).toBe(true)
        );
      });

      it('moves focus to an error panel opened while the chat was closed when the user reopens the chat', async () => {
        const { instance, root } = await bootChatOnPageLoad({
          openChatByDefault: true,
          shouldTakeFocusIfOpensAutomatically,
        });
        await act(async () => {
          await instance.changeView(ViewType.LAUNCHER);
        });
        act(() => openErrorPanel(instance));
        await settle();
        focusPageButton();

        await act(async () => {
          await instance.changeView(ViewType.MAIN_WINDOW);
        });

        await waitFor(() =>
          expect(isInside(getRetry(root), getDeepActiveElement())).toBe(true)
        );
      });

      it('moves focus to the input when the user opens the chat', async () => {
        const { instance, root } = await bootChatOnPageLoad({
          openChatByDefault: false,
          shouldTakeFocusIfOpensAutomatically,
        });
        focusPageButton();

        await act(async () => {
          await instance.changeView(ViewType.MAIN_WINDOW);
        });

        await waitFor(() =>
          expect(getDeepActiveElement()).toBe(getInput(root))
        );
      });
    }
  );

  describe('when the chat opens on page load', () => {
    it('leaves focus alone with the error panel already open when the host turned focus off', async () => {
      const button = focusPageButton();
      const { root, said } = await bootChatOnPageLoad(
        {
          openChatByDefault: true,
          shouldTakeFocusIfOpensAutomatically: false,
        },
        (instance) => openErrorPanel(instance)
      );

      expect(getRetry(root)).toBeTruthy();
      expect(getDeepActiveElement()).toBe(button);
      expect(said).toContain(`assertive: ${SPOKEN}`);
    });

    it('leaves focus alone with the error panel opening during hydration when the host turned focus off', async () => {
      const button = focusPageButton();
      const { root, said } = await bootChatOnPageLoad({
        openChatByDefault: true,
        shouldTakeFocusIfOpensAutomatically: false,
        // The panel opens inside the first open.
        messaging: historyAfterShellRenders((instance) =>
          openErrorPanel(instance)
        ),
      });

      expect(getRetry(root)).toBeTruthy();
      expect(getDeepActiveElement()).toBe(button);
      expect(said).toContain(`assertive: ${SPOKEN}`);
    });

    it('leaves focus alone when the welcome request sends and the host turned focus off', async () => {
      const button = focusPageButton();
      await bootChatOnPageLoad({
        openChatByDefault: true,
        shouldTakeFocusIfOpensAutomatically: false,
        messaging: historyAfterShellRenders(),
      });

      expect(mockCustomSendMessage).toHaveBeenCalled();
      expect(getDeepActiveElement()).toBe(button);
    });

    it('moves focus to Retry by default', async () => {
      focusPageButton();
      const { root } = await bootChatOnPageLoad(
        { openChatByDefault: true },
        (instance) => openErrorPanel(instance)
      );

      expect(isInside(getRetry(root), getDeepActiveElement())).toBe(true);
    });
  });

  describe('on mobile', () => {
    beforeEach(() => {
      mockIsMobile = true;
    });

    it('moves focus to Retry when the error panel opens', async () => {
      const { instance, root } = await bootChatOnPageLoad({
        openChatByDefault: true,
      });
      focusPageButton();

      act(() => openErrorPanel(instance));

      await waitFor(() =>
        expect(isInside(getRetry(root), getDeepActiveElement())).toBe(true)
      );
    });

    it('leaves the input unfocused when the welcome request sends on page load', async () => {
      const button = focusPageButton();
      await bootChatOnPageLoad({
        openChatByDefault: true,
        messaging: historyAfterShellRenders(),
      });

      expect(mockCustomSendMessage).toHaveBeenCalled();
      expect(getDeepActiveElement()).toBe(button);
    });

    it('leaves the input unfocused when the user opens the chat', async () => {
      const { instance } = await bootChatOnPageLoad({
        openChatByDefault: false,
      });
      const button = focusPageButton();

      await act(async () => {
        await instance.changeView(ViewType.MAIN_WINDOW);
      });
      await settle();

      expect(getDeepActiveElement()).toBe(button);
    });
  });

  it('names the dialog by its title and leaves the body out of its description', async () => {
    const { instance, root } = await bootChat();

    act(() => openErrorPanel(instance));

    const dialog = getErrorDialog(root);
    expect(dialog.ariaLabelledByElements).toEqual([getHeading(root)]);
    // Retry or the focused body reads the body; a dialog description would read it a second time.
    expect(dialog.ariaDescribedByElements ?? []).toEqual([]);
  });

  it('describes Retry by the body as plain text', async () => {
    const { instance, root } = await bootChat();

    act(() => openErrorPanel(instance));

    let description: Element;
    await waitFor(async () => {
      [description] =
        (await getRetryButton(root)).ariaDescribedByElements ?? [];
      expect(description?.textContent).toBe(SPOKEN_BODY);
    });
    // Browsing reads the rendered body, so the copy stays out of it.
    expect(description.getAttribute('aria-hidden')).toBe('true');
  });

  it('hides the decorative illustration', async () => {
    const { instance, root } = await bootChat();

    act(() => openErrorPanel(instance));

    expect(
      errorPanel(root).querySelector('svg').getAttribute('aria-hidden')
    ).toBe('true');
  });

  it('keeps the description current when the body changes while open', async () => {
    const { instance, root } = await bootChat();
    act(() => openErrorPanel(instance));
    let description: Element;
    await waitFor(async () => {
      [description] =
        (await getRetryButton(root)).ariaDescribedByElements ?? [];
      expect(description).toBeTruthy();
    });
    await waitFor(() => expect(description.textContent).toBe(SPOKEN_BODY));

    act(() => {
      instance.updateCatastrophicErrorPanel({
        isOpen: true,
        bodyText: 'Call support.',
      });
    });

    await waitFor(() => expect(description.textContent).toBe('Call support.'));
  });

  it('marks the title as a level 2 heading', async () => {
    const { root } = await bootChat();

    const heading = getHeading(root);
    expect(heading.getAttribute('role')).toBe('heading');
    expect(heading.getAttribute('aria-level')).toBe('2');
    expect(heading.hasAttribute('tabindex')).toBe(false);
  });

  it.each([
    ['Retry', false],
    ['the body text', true],
  ])(
    'does not announce the error when focus moves to %s',
    async (_, hideRetryButton) => {
      const { instance, root, said } = await bootChat();

      act(() => openErrorPanel(instance, hideRetryButton));

      const panel = (getErrorDialog(root).getRootNode() as ShadowRoot).host;
      await waitFor(() =>
        expect(isInside(panel, getDeepActiveElement())).toBe(true)
      );
      expect(await errorAnnouncements(said)).toEqual([]);
    }
  );

  it('announces the error once, assertively, when focus stays outside the panel', async () => {
    const { said } = await bootChatOnPageLoad(
      { openChatByDefault: true, shouldTakeFocusIfOpensAutomatically: false },
      (instance) => openErrorPanel(instance)
    );

    expect(await errorAnnouncements(said)).toEqual([`assertive: ${SPOKEN}`]);
  });

  it('leaves focus on the page and does not announce when the error panel opens while the chat is closed', async () => {
    const { instance, said } = await bootChatOnPageLoad({
      openChatByDefault: false,
    });
    const button = focusPageButton();

    act(() => openErrorPanel(instance));

    expect(await errorAnnouncements(said)).toEqual([]);
    expect(getDeepActiveElement()).toBe(button);
  });

  it('does not announce an error panel already open on the first render when focus moves to it', async () => {
    const { root, said } = await bootChatOnPageLoad(
      { openChatByDefault: true },
      (instance) => openErrorPanel(instance)
    );

    expect(isInside(getRetry(root), getDeepActiveElement())).toBe(true);
    expect(await errorAnnouncements(said)).toEqual([]);
  });
});
