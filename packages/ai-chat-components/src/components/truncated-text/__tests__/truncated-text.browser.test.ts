/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, fixture, html, nextFrame, waitUntil } from '@open-wc/testing';
import '../index.js';
import type CDSAIChatTruncatedText from '../src/truncated-text.js';
import { emulateMedia, sendKeys } from '../../../__tests__/browser/input.js';

function getToggle(el: CDSAIChatTruncatedText) {
  return el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
}

const LINES = 2;
const LINE_HEIGHT = 20;

// The fixture is one word wide, so each word takes a line.
const textOf = (lines: number) => Array(lines).fill('truncated').join(' ');

const isShown = (element: HTMLElement) => element.getClientRects().length > 0;

async function mountExpandable(value = textOf(20)) {
  // The element measures its text by the line height, which must be a length.
  const wrapper = await fixture(html`
    <div style="inline-size: 12ch; line-height: ${LINE_HEIGHT}px">
      <cds-aichat-truncated-text
        type="expand"
        lines=${LINES}
        expand-label="Show more"
        collapse-label="Show less"
        value=${value}></cds-aichat-truncated-text>
    </div>
  `);
  const el = wrapper.querySelector<CDSAIChatTruncatedText>(
    'cds-aichat-truncated-text'
  )!;
  await waitUntil(() => isShown(getToggle(el)), 'the toggle shows');
  return el;
}

// The box around the text, which clamps it. Only its layout tells when the
// element is done opening or closing: no event or attribute does.
const getText = (el: CDSAIChatTruncatedText) =>
  el.shadowRoot!.querySelector('slot')!.parentElement!;

async function untilExpanded(el: CDSAIChatTruncatedText) {
  const text = getText(el);
  await waitUntil(
    () =>
      text.clientHeight > LINES * LINE_HEIGHT &&
      text.clientHeight === text.scrollHeight,
    'the text expands'
  );
  // The element measures in a ResizeObserver, which a frame runs after its
  // callbacks. So the second callback comes after the last measure.
  await nextFrame();
  await nextFrame();
}

async function untilCollapsed(el: CDSAIChatTruncatedText) {
  const text = getText(el);
  await waitUntil(
    () => getComputedStyle(text).webkitLineClamp === String(LINES),
    'the text collapses'
  );
  // A hidden element loses focus as the next frame renders.
  await nextFrame();
  await nextFrame();
}

describe('truncated text', () => {
  // APG disclosure pattern
  describe('expand toggle', () => {
    afterEach(() => emulateMedia({ reducedMotion: 'no-preference' }));

    for (const { key, reducedMotion } of [
      { key: 'Enter', reducedMotion: 'no-preference' },
      { key: 'Space', reducedMotion: 'no-preference' },
      { key: 'Enter', reducedMotion: 'reduce' },
    ] as const) {
      it(`keeps focus when ${key} collapses it, with reduced motion "${reducedMotion}"`, async () => {
        await emulateMedia({ reducedMotion });
        const el = await mountExpandable();
        const toggle = getToggle(el);

        toggle.focus();
        await sendKeys({ press: key });
        await untilExpanded(el);
        expect(toggle.getAttribute('aria-expanded')).to.equal('true');
        expect(el.shadowRoot!.activeElement).to.equal(toggle);

        await sendKeys({ press: key });
        await untilCollapsed(el);
        expect(toggle.getAttribute('aria-expanded')).to.equal('false');
        expect(el.shadowRoot!.activeElement).to.equal(toggle);
      });
    }

    // As it starts closing, too little of the last line is cut off to count.
    it('keeps focus when it collapses text one line too long', async () => {
      const el = await mountExpandable(textOf(LINES + 1));
      const toggle = getToggle(el);

      toggle.focus();
      await sendKeys({ press: 'Enter' });
      await untilExpanded(el);
      expect(el.shadowRoot!.activeElement).to.equal(toggle);

      await sendKeys({ press: 'Enter' });
      await untilCollapsed(el);
      expect(el.shadowRoot!.activeElement).to.equal(toggle);
    });

    // Nothing measures the text while it's open, so collapsing has to.
    it('hides once collapsed if the text got short while expanded', async () => {
      const el = await mountExpandable();
      const toggle = getToggle(el);

      toggle.click();
      await untilExpanded(el);
      el.value = 'Short text.';
      await el.updateComplete;
      expect(isShown(toggle)).to.equal(true);

      toggle.click();
      await waitUntil(() => !isShown(toggle), 'the toggle hides');
    });
  });
});
