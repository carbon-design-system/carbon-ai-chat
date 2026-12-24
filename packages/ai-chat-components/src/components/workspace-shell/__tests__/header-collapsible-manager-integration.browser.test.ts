/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, fixture, html } from '@open-wc/testing';
import { nothing } from 'lit';
import '../index.js';
import {
  HeaderCollapsibleManager,
  type CollapsibleState,
} from '../src/header-collapsible-manager.js';
import type CDSAIChatWorkspaceShell from '../src/workspace-shell.js';

describe('HeaderCollapsibleManager with a workspace shell', () => {
  let manager: HeaderCollapsibleManager;

  afterEach(() => manager.disconnect());

  /**
   * Mounts a 600px shell with no `auto-collapsible-header`, so the shell makes
   * no manager of its own and the case's manager is the only one.
   */
  async function mountShell(
    headerHeight?: number
  ): Promise<CDSAIChatWorkspaceShell> {
    const wrapper = await fixture<HTMLElement>(html`
      <div style="block-size: 600px">
        <cds-aichat-workspace-shell>
          ${
            headerHeight === undefined
              ? nothing
              : html`
                  <div slot="toolbar" style="block-size: 50px"></div>
                  <div slot="notification" style="block-size: 40px"></div>
                  <cds-aichat-workspace-shell-header
                    title-text="Title"
                    style="box-sizing: border-box; block-size: ${headerHeight}px">
                  </cds-aichat-workspace-shell-header>
                  <div slot="footer" style="block-size: 80px"></div>
                `
          }
        </cds-aichat-workspace-shell>
      </div>
    `);
    const shell = wrapper.querySelector<CDSAIChatWorkspaceShell>(
      'cds-aichat-workspace-shell'
    )!;
    await shell.updateComplete;
    return shell;
  }

  function headerOf(shell: CDSAIChatWorkspaceShell) {
    return shell.querySelector('cds-aichat-workspace-shell-header')!;
  }

  /** Connects a manager and returns the states it reports while connecting. */
  function connect(root: ShadowRoot, host: HTMLElement): CollapsibleState[] {
    const states: CollapsibleState[] = [];
    manager = new HeaderCollapsibleManager(root, host);
    manager.connect((state) => states.push(state));
    return states;
  }

  it('asks to collapse a header taller than the space left for the body', async () => {
    const shell = await mountShell(250);

    // 600 less 50, 40, 250, and 80 leaves the body 180.
    expect(connect(shell.shadowRoot!, shell)).to.deep.equal([
      { shouldCollapse: true, availableBodyHeight: 180, headerHeight: 250 },
    ]);
  });

  it('leaves a header shorter than the space left for the body expanded', async () => {
    const shell = await mountShell(100);

    // 600 less 50, 40, 100, and 80 leaves the body 330.
    expect(connect(shell.shadowRoot!, shell)).to.deep.equal([
      { shouldCollapse: false, availableBodyHeight: 330, headerHeight: 100 },
    ]);
  });

  it('gives the body the whole height when every slot is empty', async () => {
    const shell = await mountShell();

    expect(connect(shell.shadowRoot!, shell)).to.deep.equal([
      { shouldCollapse: false, availableBodyHeight: 600, headerHeight: 0 },
    ]);
  });

  it('gives the body the whole height when the root has no slots', async () => {
    // The shell always renders its slots, so this case needs a bare root.
    const host = await fixture<HTMLElement>(
      html`<div style="block-size: 600px"></div>`
    );

    expect(connect(host.attachShadow({ mode: 'open' }), host)).to.deep.equal([
      { shouldCollapse: false, availableBodyHeight: 600, headerHeight: 0 },
    ]);
  });

  it('makes the header collapsible, then expanded again', async () => {
    const shell = await mountShell(100);
    const header = headerOf(shell);
    manager = new HeaderCollapsibleManager(shell.shadowRoot!, shell);
    expect(header.hasAttribute('collapsible')).to.be.false;

    manager.updateHeaderCollapsible(true);
    expect(header.hasAttribute('collapsible')).to.be.true;

    manager.updateHeaderCollapsible(false);
    expect(header.hasAttribute('collapsible')).to.be.false;
  });

  it('leaves a header alone when the host made it collapsible first', async () => {
    const shell = await mountShell(100);
    const header = headerOf(shell);
    header.setAttribute('collapsible', '');
    manager = new HeaderCollapsibleManager(shell.shadowRoot!, shell);
    expect(manager.hasManualOverride()).to.be.true;

    manager.updateHeaderCollapsible(false);

    expect(header.hasAttribute('collapsible')).to.be.true;
  });

  it('reports a manual override once the host makes the header collapsible', async () => {
    const shell = await mountShell(100);
    manager = new HeaderCollapsibleManager(shell.shadowRoot!, shell);
    expect(manager.hasManualOverride()).to.be.false;

    headerOf(shell).setAttribute('collapsible', '');

    expect(manager.hasManualOverride()).to.be.true;
  });
});
