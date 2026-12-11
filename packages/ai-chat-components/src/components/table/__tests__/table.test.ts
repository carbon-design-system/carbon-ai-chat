/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import '@carbon/ai-chat-components/es/components/table/index.js';
import CDSAIChatTable from '@carbon/ai-chat-components/es/components/table/src/table.js';

/**
 * This repository uses the @web/test-runner library for testing
 * Documentation on writing tests, plugins, and commands
 * here: https://modern-web.dev/docs/test-runner/overview/
 */

const headers = [{ text: 'A' }, { text: 'B' }];
const rows = Array.from({ length: 24 }, (_, i) => ({
  cells: [{ text: `row ${i} A` }, { text: `row ${i} B` }],
}));

describe('aichat table locale', function () {
  async function renderWithLocale(locale: string) {
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      errors.push(event.reason);
      event.preventDefault();
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    try {
      const el = await fixture<CDSAIChatTable>(
        html`<cds-aichat-table
          .headers=${headers}
          .rows=${rows}
          locale=${locale}></cds-aichat-table>`
      );
      await el.updateComplete;
      // The table shows a skeleton until its runtime loads.
      await waitUntil(
        () => el.shadowRoot?.querySelector('cds-table'),
        'cds-table never rendered',
        { timeout: 10000 }
      );
      const carbonTable = el.shadowRoot?.querySelector('cds-table') as
        | (HTMLElement & { locale: string; updateComplete: Promise<unknown> })
        | null;
      await carbonTable?.updateComplete;
      return { carbonTable, errors };
    } finally {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    }
  }

  it('renders with an underscore locale and gives Carbon the hyphenated tag', async () => {
    const { carbonTable, errors } = await renderWithLocale('en_GB');
    expect(errors).to.deep.equal([]);
    expect(carbonTable?.locale).to.equal('en-GB');
  });

  it('falls back to en for a locale Intl rejects', async () => {
    const { carbonTable, errors } = await renderWithLocale('not a locale');
    expect(errors).to.deep.equal([]);
    expect(carbonTable?.locale).to.equal('en');
  });

  it('passes a valid locale through', async () => {
    const { carbonTable } = await renderWithLocale('fr-CA');
    expect(carbonTable?.locale).to.equal('fr-CA');
  });
});

describe('aichat table defaultPageSize', function () {
  it('cascades into the current page size after first mount', async () => {
    const el = await fixture<CDSAIChatTable>(
      html`<cds-aichat-table
        .headers=${headers}
        .rows=${rows}></cds-aichat-table>`
    );
    await el.updateComplete;

    el.defaultPageSize = 20;
    await el.updateComplete;

    expect(el._currentPageSize).to.equal(20);
    expect(el.defaultPageSize).to.equal(20);
  });

  it('preserves a user-selected page size once the pagination dropdown has been used', async () => {
    const el = await fixture<CDSAIChatTable>(
      html`<cds-aichat-table
        .headers=${headers}
        .rows=${rows}></cds-aichat-table>`
    );
    await el.updateComplete;

    // The table's pagination handler flips `_rowsPerPageChanged` to true
    // the first time the user picks a size from the dropdown. Set the
    // flag here directly so the test stays focused on the setter gate
    // rather than driving the shadow-DOM select.
    el._rowsPerPageChanged = true;
    el._currentPageSize = 15;
    await el.updateComplete;

    el.defaultPageSize = 5;
    await el.updateComplete;

    expect(el._currentPageSize).to.equal(15);
    expect(el.defaultPageSize).to.equal(5);
  });
});

describe('aichat table loading skeleton', function () {
  it('hides the placeholder table from assistive tech', async () => {
    const el = await fixture<CDSAIChatTable>(
      html`<cds-aichat-table
        loading
        .headers=${headers}
        .rows=${rows}></cds-aichat-table>`
    );
    await el.updateComplete;

    const skeleton = el.shadowRoot!.querySelector('cds-table-skeleton');
    expect(skeleton).to.exist;
    // Carbon's skeleton puts role="table" on a host that renders a native
    // table, so the placeholder reads as a table nested in a table.
    expect(skeleton!.closest('[aria-hidden="true"]')).to.exist;
  });
});
