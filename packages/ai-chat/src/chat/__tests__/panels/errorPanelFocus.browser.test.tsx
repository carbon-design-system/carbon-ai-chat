/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import {
  BusEventType,
  type BusEventViewPreChange,
  type ChatInstance,
  PageObjectId,
  ViewType,
} from '../../../aiChatEntry';
import { byTestId, changeView, contractChat } from '../helpers/contract';
import { deep, deepAll } from '../helpers/browserPanels';
import { emulateReducedMotion } from '../helpers/browserMedia';
import {
  FOCUS_WAIT,
  focusSetup,
  hasFocus,
  openChat,
} from '../helpers/browserFocus';

/**
 * Where focus goes, and what a screen reader hears, when the error panel
 * opens. Each case runs with the panel's open animation and under reduced
 * motion, and must end the same way.
 */

const TITLE = 'Service unavailable';
const BODY = 'Try again **later**.';

focusSetup();

afterEach(async () => {
  await emulateReducedMotion(null);
});

const MOTION = ['no-preference', 'reduce'] as const;

/** The error panel's frame. */
const frame = () => byTestId(PageObjectId.CATASTROPHIC_PANEL);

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

/** The text of every assertive live region, joined. */
function assertiveText(): string {
  return deepAll('[aria-live="assertive"]')
    .map((region) => region.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ');
}

async function showError(
  instance: ChatInstance,
  hideRetryButton = false
): Promise<void> {
  await act(async () => {
    instance.updateCatastrophicErrorPanel({
      isOpen: true,
      title: TITLE,
      bodyText: BODY,
      hideRetryButton,
    });
  });
}

/** Focuses a host control outside the chat, and returns it. */
function focusOutside(): HTMLButtonElement {
  const outside = document.createElement('button');
  outside.textContent = 'Host control';
  document.body.append(outside);
  outside.focus();
  return outside;
}

/**
 * Mounts a chat that opens on page load with the error panel already open,
 * set before the shell renders.
 */
async function bootWithError(takeFocus: boolean): Promise<void> {
  await contractChat({
    launcher: { isOn: false },
    openChatByDefault: true,
    shouldTakeFocusIfOpensAutomatically: takeFocus,
    messaging: { skipWelcome: true },
    onBeforeRender: (instance) => {
      instance.once({
        type: BusEventType.VIEW_PRE_CHANGE,
        handler: (event: BusEventViewPreChange) => {
          event.newViewState.mainWindow = true;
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

describe('the error panel', () => {
  describe.each(MOTION)('with motion %s', (motion) => {
    beforeEach(async () => {
      await emulateReducedMotion(motion);
    });

    it('moves focus from the input to Retry, and announces nothing', async () => {
      const instance = await openChat('react', 'ltr');
      await showError(instance);
      await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(assertiveText()).not.toContain(TITLE);
    });

    it('moves focus to the body when Retry is hidden', async () => {
      const instance = await openChat('web-component', 'ltr');
      await showError(instance, true);
      await expect.poll(() => hasFocus(body()), FOCUS_WAIT).toBe(true);
    });

    it('takes no focus while the main window is closed, then takes it when the chat opens', async () => {
      const instance = await openChat('react', 'ltr');
      await changeView(instance, ViewType.LAUNCHER);
      const outside = focusOutside();
      await showError(instance);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(hasFocus(outside)).toBe(true);
      expect(assertiveText()).not.toContain(TITLE);
      await changeView(instance, ViewType.MAIN_WINDOW);
      await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
    });

    it('announces the title and body assertively when the page-load open leaves focus outside it', async () => {
      const outside = focusOutside();
      await bootWithError(false);
      await expect
        .poll(assertiveText, FOCUS_WAIT)
        .toContain(`${TITLE} Try again later`);
      expect(hasFocus(outside)).toBe(true);
    });

    it('takes focus at page load when the chat opens with it showing', async () => {
      focusOutside();
      await bootWithError(true);
      await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(assertiveText()).not.toContain(TITLE);
    });
  });

  it('is named by its title, describes Retry by its body, and hides its illustration', async () => {
    const instance = await openChat('react', 'ltr');
    await showError(instance);
    await expect.poll(() => hasFocus(retryButton()), FOCUS_WAIT).toBe(true);
    const heading = deep('.cds-aichat--catastrophic-error__error-heading');
    expect(heading.getAttribute('role')).toBe('heading');
    expect(heading.getAttribute('aria-level')).toBe('2');
    expect(heading.textContent).toBe(TITLE);
    const dialog = frame().shadowRoot.querySelector(
      '[role="dialog"]'
    ) as Element & { ariaLabelledByElements?: Element[] };
    expect(dialog.ariaLabelledByElements).toEqual([heading]);
    const button = retryButton() as HTMLButtonElement & {
      ariaDescribedByElements?: Element[];
    };
    await expect
      .poll(() =>
        button.ariaDescribedByElements
          ?.map((element) => element.textContent)
          .join(' ')
      )
      .toContain('Try again later');
    const illustration = deep('.cds-aichat--catastrophic-error svg');
    expect(illustration.getAttribute('aria-hidden')).toBe('true');
  });
});
