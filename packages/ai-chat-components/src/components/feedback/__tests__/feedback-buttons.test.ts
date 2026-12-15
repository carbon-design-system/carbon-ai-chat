/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import '@carbon/ai-chat-components/es/components/feedback/index.js';
import FeedbackButtons from '@carbon/ai-chat-components/es/components/feedback/src/feedback-buttons.js';

type IconButtonHost = HTMLElement & { updateComplete: Promise<unknown> };

function thumbsButtons(el: FeedbackButtons): IconButtonHost[] {
  return Array.from(el.shadowRoot!.querySelectorAll('cds-icon-button'));
}

async function innerButtons(el: FeedbackButtons): Promise<HTMLButtonElement[]> {
  await el.updateComplete;
  const hosts = thumbsButtons(el);
  await Promise.all(hosts.map((host) => host.updateComplete));
  return hosts.map(
    (host) => host.shadowRoot!.querySelector('button') as HTMLButtonElement
  );
}

/**
 * Waits until the inner button carries the expected value for an attribute;
 * `null` means the attribute is absent.
 */
async function expectInnerAttribute(
  button: HTMLButtonElement,
  name: string,
  expected: string | null
) {
  try {
    await waitUntil(() => button.getAttribute(name) === expected, '', {
      timeout: 1000,
    });
  } catch {
    // Fall through to the assertion, which reports the actual value.
  }
  expect(button.getAttribute(name), name).to.equal(expected);
}

describe('feedback buttons', function () {
  it('gives neither thumbs button aria-controls, even with a panel ID', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        panel-id="feedback-panel"
        has-positive-details
        has-negative-details
        is-negative-open></cds-aichat-feedback-buttons>`
    );
    const buttons = thumbsButtons(el);
    expect(buttons).to.have.length(2);
    for (const button of buttons) {
      expect(button.hasAttribute('aria-controls')).to.equal(false);
    }
    for (const button of await innerButtons(el)) {
      expect(button.hasAttribute('aria-controls')).to.equal(false);
    }
  });

  it('puts no role or state on the thumbs button hosts', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        has-positive-details
        has-negative-details
        is-negative-selected
        is-negative-open></cds-aichat-feedback-buttons>`
    );
    for (const host of thumbsButtons(el)) {
      expect(host.hasAttribute('role')).to.equal(false);
      expect(host.hasAttribute('aria-pressed')).to.equal(false);
      expect(host.hasAttribute('aria-expanded')).to.equal(false);
    }
  });

  it('marks each focusable thumbs button with details as expanded or collapsed', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        panel-id="feedback-panel"
        has-positive-details
        has-negative-details
        is-negative-open></cds-aichat-feedback-buttons>`
    );
    const [positive, negative] = await innerButtons(el);
    await expectInnerAttribute(positive, 'aria-expanded', 'false');
    await expectInnerAttribute(negative, 'aria-expanded', 'true');
  });

  it('leaves aria-expanded off a thumbs button with no details', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        has-negative-details></cds-aichat-feedback-buttons>`
    );
    const [positive, negative] = await innerButtons(el);
    await expectInnerAttribute(negative, 'aria-expanded', 'false');
    expect(positive.hasAttribute('aria-expanded')).to.equal(false);
  });

  it('updates pressed and expanded on the focusable buttons as a thumb toggles', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        has-positive-details
        has-negative-details></cds-aichat-feedback-buttons>`
    );
    const [positive, negative] = await innerButtons(el);
    await expectInnerAttribute(positive, 'aria-pressed', 'false');
    await expectInnerAttribute(positive, 'aria-expanded', 'false');
    await expectInnerAttribute(negative, 'aria-pressed', 'false');
    await expectInnerAttribute(negative, 'aria-expanded', 'false');

    // Select the positive thumb and open its panel, as a host does on click.
    el.isPositiveSelected = true;
    el.isPositiveOpen = true;
    el.isNegativeDisabled = true;
    await innerButtons(el);
    await expectInnerAttribute(positive, 'aria-pressed', 'true');
    await expectInnerAttribute(positive, 'aria-expanded', 'true');
    await expectInnerAttribute(negative, 'aria-pressed', 'false');
    // A disabled thumb can't open a panel, so it has no expanded state.
    await expectInnerAttribute(negative, 'aria-expanded', null);

    // Toggle it back off.
    el.isPositiveSelected = false;
    el.isPositiveOpen = false;
    el.isNegativeDisabled = false;
    await innerButtons(el);
    await expectInnerAttribute(positive, 'aria-pressed', 'false');
    await expectInnerAttribute(positive, 'aria-expanded', 'false');
    await expectInnerAttribute(negative, 'aria-expanded', 'false');
  });

  it('reports an unset selected or open property as false', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        has-positive-details
        is-positive-selected
        is-positive-open></cds-aichat-feedback-buttons>`
    );
    const [positive] = await innerButtons(el);
    await expectInnerAttribute(positive, 'aria-pressed', 'true');
    await expectInnerAttribute(positive, 'aria-expanded', 'true');

    // Hosts such as @carbon/ai-chat can pass undefined before any feedback.
    el.isPositiveSelected = undefined as unknown as boolean;
    el.isPositiveOpen = undefined as unknown as boolean;
    await innerButtons(el);
    await expectInnerAttribute(positive, 'aria-pressed', 'false');
    await expectInnerAttribute(positive, 'aria-expanded', 'false');
  });

  it('focusButton moves focus to the chosen thumb', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        has-negative-details></cds-aichat-feedback-buttons>`
    );
    const [positive, negative] = await innerButtons(el);

    await el.focusButton(false);
    expect(el.shadowRoot!.activeElement).to.equal(thumbsButtons(el)[1]);
    expect(thumbsButtons(el)[1].shadowRoot!.activeElement).to.equal(negative);

    await el.focusButton(true);
    expect(thumbsButtons(el)[0].shadowRoot!.activeElement).to.equal(positive);
  });

  it('focusButton falls back to the group when the thumb is disabled', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons
        has-negative-details
        is-negative-selected
        is-positive-disabled
        is-negative-disabled></cds-aichat-feedback-buttons>`
    );
    await innerButtons(el);

    await el.focusButton(false);
    expect(el.shadowRoot!.activeElement).to.equal(
      el.shadowRoot!.querySelector('.cds-aichat--feedback-buttons')
    );
  });

  it('names the group that takes focus, with a default and a group-label', async () => {
    const el = await fixture<FeedbackButtons>(
      html`<cds-aichat-feedback-buttons></cds-aichat-feedback-buttons>`
    );
    const group = el.shadowRoot!.querySelector(
      '.cds-aichat--feedback-buttons'
    )!;
    expect(group.getAttribute('role')).to.equal('group');
    expect(group.getAttribute('aria-label')).to.equal('Response feedback');

    el.groupLabel = 'Rate this answer';
    await el.updateComplete;
    expect(group.getAttribute('aria-label')).to.equal('Rate this answer');
    expect(el.getAttribute('group-label')).to.equal('Rate this answer');
  });
});
