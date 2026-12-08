/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  html,
  fixture,
  expect,
  elementUpdated,
  waitUntil,
} from '@open-wc/testing';
import '../index.js';
import Feedback from '../src/feedback.js';

describe('feedback', function () {
  it('should render', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback></cds-aichat-feedback>`
    );
    expect(el).to.be.instanceOf(Feedback);
    expect(el.shadowRoot).to.exist;
  });

  it('takes no disclaimer property', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback></cds-aichat-feedback>`
    );
    expect('disclaimer' in el).to.be.false;
  });

  it('shows slotted disclaimer content and hides its wrapper while the slot is empty', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback is-open></cds-aichat-feedback>`
    );
    const wrapper = el.shadowRoot!.querySelector<HTMLElement>(
      '.cds-aichat--disclaimer'
    )!;
    const slot = wrapper.querySelector<HTMLSlotElement>(
      'slot[name="disclaimer"]'
    )!;
    expect(wrapper.hidden).to.be.true;
    expect(getComputedStyle(wrapper).display).to.equal('none');

    const disclaimer = document.createElement('p');
    disclaimer.slot = 'disclaimer';
    disclaimer.textContent = 'See our terms.';
    el.append(disclaimer);
    await waitUntil(() => !wrapper.hidden, 'the disclaimer wrapper shows');
    await elementUpdated(el);
    expect(disclaimer.assignedSlot).to.equal(slot);
    expect(getComputedStyle(wrapper).display).to.not.equal('none');
    expect(disclaimer.getBoundingClientRect().height).to.be.greaterThan(0);

    disclaimer.remove();
    await waitUntil(() => wrapper.hidden, 'the empty wrapper hides again');
  });

  it('disables submit until the disclaimer checkbox is checked', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback is-open disclaimer-checkbox="I agree">
        <p slot="disclaimer">See our terms.</p>
      </cds-aichat-feedback>`
    );
    const submit = el.shadowRoot!.querySelector<
      HTMLElement & { disabled: boolean }
    >('cds-button')!;
    expect(submit.disabled).to.be.true;
    expect(el.shadowRoot!.querySelector('cds-checkbox')).to.exist;
  });

  it('respects max-length attribute', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback show-text-area></cds-aichat-feedback>`
    );

    const textarea = el.shadowRoot!.querySelector('cds-textarea');
    expect(textarea).to.exist;
    expect(textarea?.getAttribute('max-count')).to.not.exist;

    el.maxLength = 500;
    await elementUpdated(el);
    expect(textarea?.getAttribute('max-count')).to.equal('500');
  });

  it('should include selected categories in submit event', async () => {
    const categories = ['Inaccurate', 'Unhelpful', 'Not relevant'];
    let submittedCategories: string[] | undefined;

    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        show-text-area
        .categories=${categories}
        @feedback-submit=${(event: CustomEvent) => {
          submittedCategories = event.detail.selectedCategories;
        }}></cds-aichat-feedback>`
    );

    // Find and click the first category tag
    const firstTag = el.shadowRoot!.querySelector(
      'cds-selectable-tag'
    ) as HTMLElement;
    expect(firstTag).to.exist;
    expect(firstTag.getAttribute('data-content')).to.equal('Inaccurate');

    firstTag.click();
    await elementUpdated(el);

    // Find and click the third category tag
    const tags = el.shadowRoot!.querySelectorAll('cds-selectable-tag');
    const thirdTag = tags[2] as HTMLElement;
    expect(thirdTag).to.exist;
    expect(thirdTag.getAttribute('data-content')).to.equal('Not relevant');

    thirdTag.click();
    await elementUpdated(el);

    // Click submit button
    const submitButton = el.shadowRoot!.querySelector('cds-button');
    expect(submitButton).to.exist;
    (submitButton as HTMLElement).click();
    await elementUpdated(el);

    // Verify the submitted categories
    expect(submittedCategories).to.exist;
    expect(submittedCategories).to.have.lengthOf(2);
    expect(submittedCategories).to.include('Inaccurate');
    expect(submittedCategories).to.include('Not relevant');
  });
});
