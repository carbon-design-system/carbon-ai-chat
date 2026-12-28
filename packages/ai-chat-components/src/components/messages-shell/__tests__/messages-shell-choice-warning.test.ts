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
import type CDSAIChatMessagesShell from '../src/messages-shell.js';

/** Longer than the time an app has to set the property. */
const DECIDED_MS = 1200;

// The warning fires once per page, and each test file has its own page. So
// this file owns it, and the case that warns runs last.
describe('the warning when announcements is not set', () => {
  const originalWarn = console.warn;
  let warnings: string[];

  beforeEach(() => {
    warnings = [];
    console.warn = (...args) => {
      warnings.push(args.join(' '));
    };
  });

  afterEach(() => {
    console.warn = originalWarn;
    window.process.env.NODE_ENV = 'development';
  });

  const ownWarnings = () =>
    warnings.filter((text) => text.includes('announcements'));

  for (const announcements of ['on', 'off'] as const) {
    it(`stays quiet when it is ${announcements}`, async () => {
      await fixture(
        html`<cds-aichat-messages-shell
          announcements=${announcements}></cds-aichat-messages-shell>`
      );
      await aTimeout(DECIDED_MS);
      expect(ownWarnings()).to.deep.equal([]);
    });
  }

  it('stays quiet when a framework sets it soon after the first render', async () => {
    const el = await fixture<CDSAIChatMessagesShell>(
      html`<cds-aichat-messages-shell></cds-aichat-messages-shell>`
    );
    await aTimeout(100);
    el.announcements = 'on';
    await aTimeout(DECIDED_MS);
    expect(ownWarnings()).to.deep.equal([]);
  });

  it('stays quiet in production', async () => {
    window.process.env.NODE_ENV = 'production';
    await fixture(
      html`<cds-aichat-messages-shell></cds-aichat-messages-shell>`
    );
    await aTimeout(DECIDED_MS);
    expect(ownWarnings()).to.deep.equal([]);
  });

  it('stays quiet for a list that is removed before the time is up', async () => {
    const box = await fixture(html`<div></div>`);
    const rendered = document.createElement('cds-aichat-messages-shell');
    box.append(rendered);
    await rendered.updateComplete;
    rendered.remove();
    const removedAtOnce = document.createElement('cds-aichat-messages-shell');
    box.append(removedAtOnce);
    removedAtOnce.remove();
    await aTimeout(DECIDED_MS);
    expect(ownWarnings()).to.deep.equal([]);
  });

  it('gives a list that comes back the whole time again', async () => {
    const box = await fixture(html`<div></div>`);
    const el = document.createElement('cds-aichat-messages-shell');
    box.append(el);
    el.remove();
    await aTimeout(600);
    box.append(el);
    await aTimeout(600);
    expect(ownWarnings()).to.deep.equal([]);
    el.announcements = 'on';
    await aTimeout(DECIDED_MS);
    expect(ownWarnings()).to.deep.equal([]);
  });

  it('warns once for the page in development', async () => {
    const box = await fixture(html`
      <div><cds-aichat-messages-shell></cds-aichat-messages-shell></div>
    `);
    // A move starts the time again.
    box.append(box.firstElementChild!);
    await aTimeout(DECIDED_MS);
    expect(ownWarnings()).to.have.length(1);
    await fixture(html`
      <div>
        <cds-aichat-messages-shell></cds-aichat-messages-shell>
        <cds-aichat-messages-shell></cds-aichat-messages-shell>
      </div>
    `);
    await aTimeout(DECIDED_MS);
    await fixture(
      html`<cds-aichat-messages-shell></cds-aichat-messages-shell>`
    );
    await aTimeout(DECIDED_MS);
    expect(ownWarnings()).to.have.length(1);
    expect(ownWarnings()[0]).to.contain('<cds-aichat-messages-shell>');
  });
});
