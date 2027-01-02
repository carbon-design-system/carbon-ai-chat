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
import { sendKeys } from '../../../__tests__/browser/input.js';
import '../index.js';
import Feedback from '../src/feedback.js';

type LitHost = HTMLElement & { updateComplete: Promise<unknown> };

/**
 * Returns the focusable element inside each category tag: Carbon's inner
 * `cds-tag`, which carries `role="button"`.
 */
async function categoryTags(el: Feedback): Promise<HTMLElement[]> {
  await el.updateComplete;
  const hosts = Array.from(
    el.shadowRoot!.querySelectorAll<LitHost>('cds-selectable-tag')
  );
  await Promise.all(hosts.map((host) => host.updateComplete));
  return hosts.map(
    (host) => host.shadowRoot!.querySelector('cds-tag') as HTMLElement
  );
}

/**
 * Waits for every category tag's pressed state to match; fails with the
 * values it saw.
 */
async function expectPressed(el: Feedback, expected: string[]) {
  const read = async () =>
    (await categoryTags(el)).map((tag) => tag.getAttribute('aria-pressed'));
  let actual = await read();
  try {
    await waitUntil(
      async () => {
        actual = await read();
        return JSON.stringify(actual) === JSON.stringify(expected);
      },
      '',
      { timeout: 1000 }
    );
  } catch {
    // Fall through to the assertion, which reports the actual values.
  }
  expect(actual).to.deep.equal(expected);
}

describe('feedback', function () {
  it('should render', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback></cds-aichat-feedback>`
    );
    expect(el).to.be.instanceOf(Feedback);
    expect(el.shadowRoot).to.exist;
  });

  it('adds no height to a line of text while closed', async () => {
    const line = await fixture<HTMLElement>(
      html`<div>
        <span>Was this response helpful to you?</span>
        <cds-aichat-feedback></cds-aichat-feedback>
        <button>Copy</button>
      </div>`
    );
    const panel = line.querySelector<Feedback>('cds-aichat-feedback')!;
    await elementUpdated(panel);
    const { height } = line.getBoundingClientRect();
    panel.remove();
    expect(line.getBoundingClientRect().height).to.equal(height);
  });

  it('is not shown while hidden, even when open', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback is-open hidden></cds-aichat-feedback>`
    );
    expect(el.getBoundingClientRect().height).to.equal(0);
    el.hidden = false;
    expect(el.getBoundingClientRect().height).to.be.greaterThan(0);
  });

  describe('width in a flex row', () => {
    const ROW_WIDTH = 600;

    /** Mounts a panel after a label in a flex row, as a host's toolbar does. */
    async function mountRow(isOpen: boolean) {
      const row = await fixture<HTMLElement>(
        html`<div style="display: flex; inline-size: ${ROW_WIDTH}px">
          <span>Was this response helpful to you?</span>
          <cds-aichat-feedback ?is-open=${isOpen}></cds-aichat-feedback>
        </div>`
      );
      const label = row.querySelector('span')!;
      const panel = row.querySelector<Feedback>('cds-aichat-feedback')!;
      await elementUpdated(panel);
      return {
        panel,
        labelWidth: () => label.getBoundingClientRect().width,
        panelWidth: () => panel.getBoundingClientRect().width,
      };
    }

    it('takes no space while closed', async () => {
      const { panel, labelWidth, panelWidth } = await mountRow(false);
      expect(panelWidth()).to.equal(0);
      const width = labelWidth();
      panel.remove();
      expect(labelWidth()).to.equal(width);
    });

    it('fills the rest of the row while open', async () => {
      const { panel, labelWidth, panelWidth } = await mountRow(true);
      expect(panelWidth()).to.be.greaterThan(ROW_WIDTH / 2);
      expect(labelWidth() + panelWidth()).to.be.closeTo(ROW_WIDTH, 1);

      panel.isOpen = false;
      await elementUpdated(panel);
      expect(panelWidth()).to.equal(0);
    });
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

    // Click the focusable inner tag, as a user does.
    (await categoryTags(el))[0].click();
    await elementUpdated(el);

    // Find and click the third category tag
    const tags = el.shadowRoot!.querySelectorAll('cds-selectable-tag');
    const thirdTag = tags[2] as HTMLElement;
    expect(thirdTag).to.exist;
    expect(thirdTag.getAttribute('data-content')).to.equal('Not relevant');

    (await categoryTags(el))[2].click();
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

  it('marks unselected category tags as not pressed', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        .categories=${['Inaccurate', 'Unhelpful']}></cds-aichat-feedback>`
    );
    const tags = await categoryTags(el);
    expect(tags.map((tag) => tag.getAttribute('role'))).to.deep.equal([
      'button',
      'button',
    ]);
    await expectPressed(el, ['false', 'false']);
  });

  it('marks category tags selected by initial values as pressed', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        .categories=${['Inaccurate', 'Unhelpful']}
        .initialValues=${{
          selectedCategories: ['Unhelpful'],
        }}></cds-aichat-feedback>`
    );
    await expectPressed(el, ['false', 'true']);
  });

  it('updates the pressed state as a category tag toggles', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        .categories=${['Inaccurate', 'Unhelpful']}></cds-aichat-feedback>`
    );
    // Click the focusable inner tag, as a user does.
    const toggle = async (index: number) =>
      (await categoryTags(el))[index].click();

    await toggle(0);
    await expectPressed(el, ['true', 'false']);

    await toggle(1);
    await expectPressed(el, ['true', 'true']);

    await toggle(0);
    await expectPressed(el, ['false', 'true']);
  });

  it('records each category once per click', async () => {
    let submitted: string[] | undefined;
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        .categories=${['Inaccurate', 'Unhelpful']}
        @feedback-submit=${(event: CustomEvent) => {
          submitted = event.detail.selectedCategories;
        }}></cds-aichat-feedback>`
    );

    (await categoryTags(el))[1].click();
    await expectPressed(el, ['false', 'true']);

    el.shadowRoot!.querySelector<HTMLElement>('cds-button')!.click();
    expect(submitted).to.deep.equal(['Unhelpful']);
  });

  it('selects and clears a category with Space and Enter', async () => {
    let submitted: string[] | undefined;
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        .categories=${['Inaccurate', 'Unhelpful', 'Not relevant']}
        @feedback-submit=${(event: CustomEvent) => {
          submitted = event.detail.selectedCategories;
        }}></cds-aichat-feedback>`
    );
    const submit = () =>
      el.shadowRoot!.querySelector<HTMLElement>('cds-button')!.click();

    (await categoryTags(el))[0].focus();
    await sendKeys({ press: 'Space' });
    await expectPressed(el, ['true', 'false', 'false']);

    (await categoryTags(el))[2].focus();
    await sendKeys({ press: 'Enter' });
    await expectPressed(el, ['true', 'false', 'true']);

    submit();
    expect(submitted).to.have.members(['Inaccurate', 'Not relevant']);

    (await categoryTags(el))[0].focus();
    await sendKeys({ press: 'Enter' });
    await expectPressed(el, ['false', 'false', 'true']);

    (await categoryTags(el))[2].focus();
    await sendKeys({ press: 'Space' });
    await expectPressed(el, ['false', 'false', 'false']);

    submit();
    expect(submitted).to.deep.equal([]);
  });

  it('keeps read-only categories unchanged', async () => {
    const el = await fixture<Feedback>(
      html`<cds-aichat-feedback
        is-open
        is-readonly
        .categories=${['Inaccurate', 'Unhelpful']}
        .initialValues=${{
          selectedCategories: ['Unhelpful'],
        }}></cds-aichat-feedback>`
    );
    await expectPressed(el, ['false', 'true']);

    const tags = await categoryTags(el);
    tags[0].click();
    tags[1].click();
    tags[1].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        composed: true,
      })
    );
    await expectPressed(el, ['false', 'true']);
  });
});
