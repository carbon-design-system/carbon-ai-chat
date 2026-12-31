/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — Float, detailed behavior.
 *
 * Runs against both the React and Web Components examples. Each project
 * checks the same behavior through its own host application.
 *
 * Covers this example's one concern — a floating chat window that opens
 * from the host's own launcher and closes back to it — plus the baseline:
 * it mounts with no console errors and settles one streamed reply from the
 * mock backend. Also covers the launcher's accessibility: keyboard
 * reachable with a name, out of the accessibility tree while the window is
 * open, a visible focus ring, reflow at 320px, and reduced motion. Focus
 * return to the launcher is recorded as a fixme. On a viewport under 500px
 * in either direction, the window fills the screen with square corners.
 */

import { PageObjectId } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import {
  expect,
  expectNoBuiltInLauncher,
  openExample,
  test,
  waitForChatReady,
} from '../helpers';

/** The example's own launcher, by its accessible name. */
function launcher(page: Page) {
  return page.getByRole('button', { name: 'Open chat', exact: true });
}

/** The floating window: the host-styled chat element. */
function floatWindow(page: Page) {
  return page.locator(
    'cds-aichat.cds-aichat-float--open, cds-aichat.cds-aichat-float--close'
  );
}

/** The start-start corner radius of the chat's frame, in pixels. */
function frameRadius(page: Page) {
  return page.evaluate(() => {
    const shell = document
      .querySelector('cds-aichat')
      ?.shadowRoot?.querySelector('cds-aichat-container')
      ?.shadowRoot?.querySelector('cds-aichat-shell');
    const frame = shell?.shadowRoot?.querySelector('.shell');
    return frame
      ? parseFloat(getComputedStyle(frame).borderStartStartRadius)
      : NaN;
  });
}

async function closeByKeyboard(page: Page) {
  await page.getByRole('button', { name: /close|minimi/i }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeHidden();
}

test.describe('opened from the launcher', () => {
  test.beforeEach(async ({ page }) => {
    await openExample(page);
    await launcher(page).click();
    await waitForChatReady(page, PageObjectId.INPUT);
  });

  test('opens from the launcher with a usable prompt', async ({ page }) => {
    await expect(page.getByTestId(PageObjectId.CHAT_WIDGET)).toBeVisible();
    await expect(page.getByTestId(PageObjectId.INPUT)).toBeEditable();
    // While the window is open the launcher leaves the accessibility tree.
    await expect(launcher(page)).toBeHidden();
    await expectNoBuiltInLauncher(page);
  });

  test('closes and reopens from the launcher by keyboard', async ({ page }) => {
    await closeByKeyboard(page);
    // The closed window takes no space and has no tab stops.
    await expect(floatWindow(page)).toHaveClass(/cds-aichat-float--close/);
    await expect(floatWindow(page)).toHaveCSS('display', 'none');
    await expectNoBuiltInLauncher(page);
    // Focus does not return to the launcher on close (see the fixme below).
    await launcher(page).focus();
    await page.keyboard.press('Enter');
    await waitForChatReady(page, PageObjectId.INPUT);
  });

  // Observed: focus falls to <body> on close; the host launcher doesn't take
  // it back. Tracked in #2519.
  test.fixme('returns focus to the launcher when the chat closes', async ({
    page,
  }) => {
    await closeByKeyboard(page);
    await expect(launcher(page)).toBeFocused();
  });

  test('settles one streamed mock reply and clears the prompt', async ({
    page,
  }) => {
    const input = page.getByTestId(PageObjectId.INPUT);
    await input.fill('stream request');
    await expect(input).toHaveValue('stream request');
    await page.getByRole('button', { name: /send/i }).click();
    await expect(
      page
        .getByTestId(PageObjectId.MAIN_PANEL)
        .getByText('Vel congue semper, rhoncus tempus nisl nam.', {
          exact: false,
        })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /stop/i })).toHaveCount(0);
    await expect(input).toHaveValue('');
  });

  test('stops a streamed reply and marks it stopped', async ({ page }) => {
    await page.getByTestId(PageObjectId.INPUT).fill('stream request');
    await page.getByRole('button', { name: /send/i }).click();
    const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
    await expect(
      panel.getByText('Lorem ipsum odor amet', { exact: false })
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Stop response', exact: true })
      .click();
    // The back end answers the abort with a `stream_stopped` final item.
    await expect(
      panel.getByText('Response stopped', { exact: true })
    ).toBeVisible();
    await expect(
      panel.getByText('Vel congue semper, rhoncus tempus nisl nam.', {
        exact: false,
      })
    ).toHaveCount(0);
  });
});

test('shows the launcher only after the chat renders, with no built-in launcher', async ({
  page,
}) => {
  await openExample(page);
  await expect(launcher(page)).toBeVisible();
  await expectNoBuiltInLauncher(page);
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeHidden();
});

test('opens by keyboard and moves focus into the chat', async ({ page }) => {
  await openExample(page);
  await expect(launcher(page)).toBeVisible();
  // Tab reaches the launcher: the closed chat before it has no tab stops.
  await page.keyboard.press('Tab');
  await expect(launcher(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await waitForChatReady(page, PageObjectId.INPUT);
  // Focus inside a shadow root reports its host, the chat element, as the
  // document's active element.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const chat = document.querySelector('cds-aichat');
        const active = document.activeElement;
        return Boolean(
          chat && active && (chat === active || chat.contains(active))
        );
      })
    )
    .toBe(true);
});

test('shows a visible focus indicator on the launcher', async ({ page }) => {
  await openExample(page);
  await expect(launcher(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(launcher(page)).toBeFocused();
  // The ring is drawn by the launcher's inner button, in its shadow root.
  const ring = await launcher(page).evaluate((button) => {
    const style = getComputedStyle(button);
    return {
      outline:
        style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
      shadow: style.boxShadow !== 'none',
    };
  });
  expect(ring.outline || ring.shadow).toBe(true);
});

test('fits a 320px-wide viewport with no horizontal scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openExample(page);
  await launcher(page).click();
  await waitForChatReady(page, PageObjectId.INPUT);
  const box = await page.getByTestId(PageObjectId.CHAT_WIDGET).boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 320).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});

// The other cases run with reduced motion (see `openExample`), where the
// example skips the animation. This one plays it.
test('opens and closes with the animation when motion is allowed', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await launcher(page).click();
  await waitForChatReady(page, PageObjectId.INPUT);
  // animationend finishes the opening phase.
  await expect(floatWindow(page)).not.toHaveClass(/--opening/);
  // The window keeps its contents while it animates out: the closing
  // animation starts before the chat hides the prompt.
  const atClosingStart = page.evaluate(
    (inputTestId) =>
      new Promise<{ closing: boolean; inputVisible: boolean }>((resolve) => {
        const chat = document.querySelector('cds-aichat')!;
        // The prompt sits in nested shadow roots.
        const find = (root: ParentNode): Element | null => {
          const hit = root.querySelector(`[data-testid="${inputTestId}"]`);
          if (hit) {
            return hit;
          }
          for (const element of Array.from(root.querySelectorAll('*'))) {
            const deep = element.shadowRoot && find(element.shadowRoot);
            if (deep) {
              return deep;
            }
          }
          return null;
        };
        chat.addEventListener('animationstart', (event) => {
          if (event.target !== chat) {
            return;
          }
          const input = find(document) as HTMLElement | null;
          resolve({
            closing: chat.classList.contains('cds-aichat-float--closing'),
            inputVisible: Boolean(input?.checkVisibility()),
          });
        });
      }),
    PageObjectId.INPUT
  );
  await page.getByRole('button', { name: /close|minimi/i }).click();
  expect(await atClosingStart).toEqual({ closing: true, inputVisible: true });
  await expect(floatWindow(page)).toHaveClass(/cds-aichat-float--close/);
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeHidden();
  await expect(launcher(page)).toBeVisible();
});

for (const size of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`fills a ${size.width}x${size.height} viewport, 2px from each edge, with square corners`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openExample(page);
    await launcher(page).click();
    await waitForChatReady(page, PageObjectId.INPUT);
    await expect(floatWindow(page)).toHaveClass(/cds-aichat-fullscreen/);
    const box = await floatWindow(page).boundingBox();
    expect(box).not.toBeNull();
    for (const gap of [
      box!.x,
      box!.y,
      size.width - (box!.x + box!.width),
      size.height - (box!.y + box!.height),
    ]) {
      expect(Math.abs(gap - 2)).toBeLessThanOrEqual(1);
    }
    await expect.poll(() => frameRadius(page)).toBe(0);
  });
}

test('keeps the floating window with round corners on a wide viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openExample(page);
  await launcher(page).click();
  await waitForChatReady(page, PageObjectId.INPUT);
  await expect(floatWindow(page)).not.toHaveClass(/cds-aichat-fullscreen/);
  await expect.poll(() => frameRadius(page)).toBeGreaterThan(0);
});

test('switches between the floating window and full screen as the viewport changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openExample(page);
  await launcher(page).click();
  await waitForChatReady(page, PageObjectId.INPUT);
  await expect(floatWindow(page)).not.toHaveClass(/cds-aichat-fullscreen/);

  // A rotation or resize while the chat is open must follow the media query.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(floatWindow(page)).toHaveClass(/cds-aichat-fullscreen/);
  await expect.poll(() => frameRadius(page)).toBe(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(floatWindow(page)).not.toHaveClass(/cds-aichat-fullscreen/);
  await expect.poll(() => frameRadius(page)).toBeGreaterThan(0);
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeVisible();
});

test('keeps Tab off the covered page while the window fills the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openExample(page);
  await launcher(page).click();
  await waitForChatReady(page, PageObjectId.INPUT);
  // Focus inside the chat reports the chat element; past its last control,
  // focus leaves the page rather than landing on something it covers.
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    const active = await page.evaluate(
      () => document.activeElement?.tagName.toLowerCase() ?? 'none'
    );
    expect(['cds-aichat', 'body']).toContain(active);
  }
});
