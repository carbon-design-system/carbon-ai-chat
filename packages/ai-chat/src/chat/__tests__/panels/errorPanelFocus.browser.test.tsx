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

import {
  BusEventType,
  type BusEventViewPreChange,
  type ChatInstance,
  PageObjectId,
  type PublicConfig,
  ViewType,
} from '../../../aiChatEntry';
import {
  byTestId,
  changeView,
  contractChat,
  contractElement,
  fakeBackend,
  focusHostButton,
} from '../helpers/contract';
import { deep, deepAll } from '../helpers/browserPanels';
import type ChatShell from '../../components/shell/ChatShell';
import { emulateReducedMotion } from '../helpers/browserMedia';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  isVisible,
} from '../helpers/browserFocus';

/**
 * Where focus goes, and what the live regions say, when the error panel
 * opens. Each case runs on both floating hosts, `ChatContainer` and
 * `cds-aichat-container`, with the panel's open animation on and off.
 */

const TITLE = 'Service unavailable';
const BODY = 'Try again **later**.';

/** The body as the announcer joins it: one space between text nodes. */
const SPOKEN = `${TITLE} Try again later .`;

/** Longer than a panel's open animation and the announcer's delay. */
const SETTLED = 600;

focusSetup();

afterEach(async () => {
  await emulateReducedMotion(null);
});

/** Retry's native button, inside its shadow root. */
function retryButton(): HTMLButtonElement | null {
  return (
    deep<HTMLElement>(
      '.cds-aichat--catastrophic-error__restart-button'
    )?.shadowRoot?.querySelector('button') ?? null
  );
}

/** The element the body renders into. */
const body = () => deep('.cds-aichat--catastrophic-error__error-body');

const input = () => byTestId(PageObjectId.INPUT);
const launcher = () => byTestId(PageObjectId.LAUNCHER);
const errorPanel = () => byTestId(PageObjectId.CATASTROPHIC_PANEL);

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLED));

/** The text of every assertive live region, joined. */
function assertiveText(): string {
  return deepAll('[aria-live="assertive"]')
    .map((region) => region.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ');
}

/**
 * Counts each write of the error to an assertive live region from now on,
 * frame by frame. A second write can replace the first one's text, so the
 * text left at the end can't show a double announcement.
 */
function countAnnouncements(): () => number {
  const last = new Map<Element, string>();
  let count = 0;
  let running = true;
  const read = () => {
    for (const region of deepAll('[aria-live="assertive"]')) {
      const text = region.textContent ?? '';
      if (text !== (last.get(region) ?? '') && text.includes(TITLE)) {
        count += 1;
      }
      last.set(region, text);
    }
    if (running) {
      requestAnimationFrame(read);
    }
  };
  read();
  onTestFinished(() => {
    running = false;
  });
  return () => count;
}

/** Makes the native shell's next render throw, and waits for the error view. */
async function crashShell(onError: () => void): Promise<void> {
  const shell = deep<ChatShell>('cds-aichat-chat-shell');
  vi.spyOn(
    shell as unknown as { renderView: () => unknown },
    'renderView'
  ).mockImplementationOnce(() => {
    throw new Error('Native shell failed');
  });
  await act(async () => shell.requestUpdate());
  await expect.poll(() => vi.mocked(onError).mock.calls.length).toBe(1);
  await shell.updateComplete;
}

/** Mounts the chat closed behind its launcher, unless `config` opens it. */
async function mountChat(
  framework: (typeof HOSTS)[number],
  config: Partial<PublicConfig> & {
    onBeforeRender?: (instance: ChatInstance) => void;
  } = {}
): Promise<ChatInstance> {
  const merged = {
    ...config,
    messaging: {
      skipWelcome: true,
      customSendMessage: fakeBackend({ autoResolve: true }).customSendMessage,
      ...config.messaging,
    },
  };
  const { instance } =
    framework === 'react'
      ? await contractChat(merged)
      : await contractElement('cds-aichat-container', { properties: merged });
  return instance;
}

/** Opens the chat from its launcher, as a user does. */
async function openFromLauncher(): Promise<void> {
  await expect.poll(() => isVisible(launcher()), FOCUS_WAIT).toBe(true);
  await userEvent.click(launcher());
}

/** Mounts the chat, opens it from the launcher, and waits for the input's focus. */
async function openedChat(
  framework: (typeof HOSTS)[number],
  config: Partial<PublicConfig> = {}
): Promise<ChatInstance> {
  const instance = await mountChat(framework, config);
  await openFromLauncher();
  await expect.poll(() => isVisible(input()), FOCUS_WAIT).toBe(true);
  await settle();
  input().focus();
  await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
  return instance;
}

const update = (
  instance: ChatInstance,
  state: Parameters<ChatInstance['updateCatastrophicErrorPanel']>[0]
) => act(async () => instance.updateCatastrophicErrorPanel(state));

const showError = (instance: ChatInstance, hideRetryButton = false) =>
  update(instance, {
    isOpen: true,
    title: TITLE,
    bodyText: BODY,
    hideRetryButton,
  });

/**
 * Mounts a chat that opens on page load with the error panel already open,
 * set before the shell renders.
 */
function bootWithError(
  framework: (typeof HOSTS)[number],
  shouldTakeFocusIfOpensAutomatically: boolean,
  openDelay = 0
): Promise<ChatInstance> {
  return mountChat(framework, {
    openChatByDefault: true,
    shouldTakeFocusIfOpensAutomatically,
    onBeforeRender: (instance) => {
      instance.once({
        type: BusEventType.VIEW_PRE_CHANGE,
        handler: async (event: BusEventViewPreChange) => {
          event.newViewState.mainWindow = true;
          if (openDelay) {
            await new Promise((resolve) => setTimeout(resolve, openDelay));
          }
        },
      });
      instance.updateCatastrophicErrorPanel({
        isOpen: true,
        title: TITLE,
        bodyText: BODY,
      });
    },
  });
}

describe.each(HOSTS)('the error panel on the %s host', (framework) => {
  describe.each(['no-preference', 'reduce'] as const)(
    'with motion %s',
    (motion) => {
      beforeEach(async () => {
        await emulateReducedMotion(motion);
      });

      it.each([true, false])(
        'moves focus to Retry when the chat opens on a panel opened while it was closed, with auto focus %s',
        async (shouldTakeFocusIfOpensAutomatically) => {
          const instance = await mountChat(framework, {
            shouldTakeFocusIfOpensAutomatically,
          });
          const outside = focusHostButton();
          await showError(instance);
          await settle();
          expect(hasFocus(outside)).toBe(true);
          expect(assertiveText()).not.toContain(TITLE);

          await openFromLauncher();
          await expect
            .poll(() => hasFocus(retryButton()), FOCUS_WAIT)
            .toBe(true);
          await settle();
          expect(hasFocus(retryButton())).toBe(true);
          expect(assertiveText()).not.toContain(TITLE);
        }
      );

      it.each([true, false])(
        'moves focus to Retry when the chat reopens on a panel opened while it was closed, with auto focus %s',
        async (shouldTakeFocusIfOpensAutomatically) => {
          const instance = await openedChat(framework, {
            shouldTakeFocusIfOpensAutomatically,
          });
          await changeView(instance, ViewType.LAUNCHER);
          await expect.poll(() => isVisible(input()), FOCUS_WAIT).toBe(false);
          await showError(instance);
          await settle();
          expect(assertiveText()).not.toContain(TITLE);

          await openFromLauncher();
          await expect
            .poll(() => hasFocus(retryButton()), FOCUS_WAIT)
            .toBe(true);
          await settle();
          expect(hasFocus(retryButton())).toBe(true);
          expect(assertiveText()).not.toContain(TITLE);
        }
      );

      it.each([true, false])(
        'moves focus from the input to Retry and back, and announces nothing, with auto focus %s',
        async (shouldTakeFocusIfOpensAutomatically) => {
          const instance = await openedChat(framework, {
            shouldTakeFocusIfOpensAutomatically,
          });
          await showError(instance);
          await expect
            .poll(() => hasFocus(retryButton()), FOCUS_WAIT)
            .toBe(true);
          await settle();
          expect(assertiveText()).not.toContain(TITLE);
          await update(instance, { isOpen: false });
          await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
        }
      );

      it('moves focus to the body and back when Retry is hidden', async () => {
        const instance = await openedChat(framework);
        await showError(instance, true);
        await expect.poll(() => hasFocus(body()), FOCUS_WAIT).toBe(true);
        await settle();
        expect(assertiveText()).not.toContain(TITLE);
        await update(instance, { isOpen: false });
        await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
      });

      it('takes focus at page load when the chat opens on it', async () => {
        focusHostButton();
        await bootWithError(framework, true);
        await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
        await settle();
        expect(assertiveText()).not.toContain(TITLE);
      });

      it('announces the error instead when the host turned page-load focus off', async () => {
        const outside = focusHostButton();
        const announcements = countAnnouncements();
        await bootWithError(framework, false);
        await expect.poll(assertiveText, FOCUS_WAIT).toContain(SPOKEN);
        await settle();
        expect(announcements()).toBe(1);
        expect(hasFocus(outside)).toBe(true);
      });

      it.each([true, false])(
        'reaches the user once when the page-load open finishes after the panel opened, with auto focus %s',
        async (shouldTakeFocusIfOpensAutomatically) => {
          const outside = focusHostButton();
          const announcements = countAnnouncements();
          await bootWithError(
            framework,
            shouldTakeFocusIfOpensAutomatically,
            200
          );
          await expect
            .poll(
              () =>
                shouldTakeFocusIfOpensAutomatically
                  ? hasFocus(retryButton())
                  : announcements() > 0,
              FOCUS_WAIT
            )
            .toBe(true);
          await settle();
          expect(announcements()).toBe(
            shouldTakeFocusIfOpensAutomatically ? 0 : 1
          );
          expect(hasFocus(outside)).toBe(!shouldTakeFocusIfOpensAutomatically);
        }
      );
    }
  );

  it('takes focus after the shell fails to render, and again when the chat reopens on it', async () => {
    const onError = vi.fn();
    const instance = await openedChat(framework, { onError });
    await crashShell(onError);
    await showError(instance);
    await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);

    await changeView(instance, ViewType.LAUNCHER);
    await settle();
    focusHostButton();
    await openFromLauncher();
    await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
  });

  it('announces its title when the body is empty and page-load focus is off', async () => {
    const outside = focusHostButton();
    const announcements = countAnnouncements();
    await mountChat(framework, {
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
      onBeforeRender: (instance) =>
        instance.updateCatastrophicErrorPanel({
          isOpen: true,
          title: TITLE,
          bodyText: '',
        }),
    });
    await expect.poll(announcements, FOCUS_WAIT).toBe(1);
    expect(hasFocus(outside)).toBe(true);
  });

  it('is named by its title, describes Retry by its body, and hides its illustration', async () => {
    const instance = await openedChat(framework);
    await showError(instance);
    await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
    const heading = deep('.cds-aichat--catastrophic-error__error-heading');
    expect(heading.getAttribute('role')).toBe('heading');
    expect(heading.getAttribute('aria-level')).toBe('2');
    expect(heading.textContent).toBe(TITLE);
    const dialog = errorPanel().shadowRoot.querySelector('[role="dialog"]');
    expect(dialog.ariaLabelledByElements).toEqual([heading]);
    // Retry or the focused body reads the body; a description on the dialog
    // would read it twice.
    expect(dialog.ariaDescribedByElements ?? []).toEqual([]);
    const description = () =>
      retryButton()
        .ariaDescribedByElements?.map((element) => element.textContent)
        .join(' ');
    await expect.poll(description, FOCUS_WAIT).toBe('Try again later .');
    await update(instance, { isOpen: true, bodyText: 'Call support.' });
    await expect.poll(description, FOCUS_WAIT).toBe('Call support.');
    expect(
      deep('.cds-aichat--catastrophic-error svg').getAttribute('aria-hidden')
    ).toBe('true');
  });
});
