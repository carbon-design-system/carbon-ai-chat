/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { aTimeout, expect, fixture, html } from '@open-wc/testing';
import '../index.js';

// The warning fires once per page, so this case needs a file of its own.
describe('the warning when announcements has an unknown value', () => {
  const originalWarn = console.warn;

  afterEach(() => {
    console.warn = originalWarn;
  });

  it('warns, because an unknown value is not a choice', async () => {
    const warnings: string[] = [];
    console.warn = (...args) => {
      warnings.push(args.join(' '));
    };
    await fixture(
      html`<cds-aichat-messages-shell
        announcements="true"></cds-aichat-messages-shell>`
    );
    await aTimeout(1200);
    expect(
      warnings.filter((text) => text.includes('announcements'))
    ).to.have.length(1);
  });
});
