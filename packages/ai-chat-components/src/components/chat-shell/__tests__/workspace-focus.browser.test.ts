/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import '../index.js';
import CDSAIChatShell from '../src/shell.js';
import { getDeepActiveElement } from '../../../globals/utils/focus-utils.js';

/**
 * Where focus goes when a workspace shown beside the messages opens and
 * closes. Shown as a panel, the workspace is one of the shell's panels, and
 * the panel tests cover it.
 */

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe('cds-aichat-shell inline workspace focus', () => {
  let shell: CDSAIChatShell;
  let opener: HTMLButtonElement;
  let action: HTMLButtonElement;

  beforeEach(async () => {
    shell = await fixture<CDSAIChatShell>(html`
      <cds-aichat-shell style="display: block; width: 1400px; height: 600px">
        <button slot="input">Open workspace</button>
        <div slot="workspace"><button>Workspace action</button></div>
      </cds-aichat-shell>
    `);
    opener = shell.querySelector('[slot="input"]')!;
    action = shell.querySelector('[slot="workspace"] button')!;
  });

  async function openWorkspace(focusOnOpen = false) {
    opener.focus();
    shell.focusWorkspaceOnOpen = focusOnOpen;
    shell.showWorkspace = true;
    await shell.updateComplete;
    await waitUntil(
      () => !action.isConnected || action.getClientRects().length > 0,
      'the workspace shows inline'
    );
    expect(shell.hasAttribute('workspace-in-container')).to.be.true;
  }

  async function closeWorkspace() {
    shell.showWorkspace = false;
    await shell.updateComplete;
    await nextFrame();
    await nextFrame();
  }

  it('moves focus to the first control when focusWorkspaceOnOpen is set', async () => {
    await openWorkspace(true);
    await waitUntil(
      () => getDeepActiveElement() === action,
      'focus moves into the workspace'
    );
  });

  it('takes the setting from the focus-workspace-on-open attribute', async () => {
    shell.setAttribute('focus-workspace-on-open', '');
    await shell.updateComplete;
    expect(shell.focusWorkspaceOnOpen).to.be.true;
    opener.focus();
    shell.showWorkspace = true;
    await waitUntil(
      () => getDeepActiveElement() === action,
      'focus moves into the workspace'
    );
  });

  it('focuses the workspace region when it has no control', async () => {
    action.remove();
    await openWorkspace(true);
    await waitUntil(
      () => getDeepActiveElement()?.getAttribute('role') === 'region',
      'focus moves to the workspace region'
    );
    expect(getDeepActiveElement()?.getAttribute('aria-label')).to.equal(
      shell.workspaceAriaLabel
    );
  });

  it('leaves focus where it is when focusWorkspaceOnOpen is not set', async () => {
    await openWorkspace();
    await nextFrame();
    await nextFrame();
    await nextFrame();
    expect(getDeepActiveElement()).to.equal(opener);
  });

  it('keeps focus the user moved elsewhere while it opened', async () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    try {
      opener.focus();
      shell.focusWorkspaceOnOpen = true;
      shell.showWorkspace = true;
      await shell.updateComplete;
      outside.focus();
      await nextFrame();
      await nextFrame();
      await nextFrame();
      expect(getDeepActiveElement()).to.equal(outside);
    } finally {
      outside.remove();
    }
  });

  it('returns focus to the opener after focusWorkspaceOnOpen moved it in', async () => {
    await openWorkspace(true);
    await waitUntil(() => getDeepActiveElement() === action);
    await closeWorkspace();
    expect(getDeepActiveElement()).to.equal(opener);
  });

  it('returns focus to what had it when the workspace opened', async () => {
    await openWorkspace();
    action.focus();
    await closeWorkspace();
    expect(getDeepActiveElement()).to.equal(opener);
  });

  it('keeps focus the user moved outside the workspace', async () => {
    await openWorkspace();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    try {
      outside.focus();
      await closeWorkspace();
      expect(getDeepActiveElement()).to.equal(outside);
    } finally {
      outside.remove();
    }
  });

  it('requests a fallback when what had focus is gone', async () => {
    await openWorkspace();
    action.focus();
    opener.remove();
    let fallbacks = 0;
    shell.addEventListener('cds-aichat-shell-panel-focus-fallback', () => {
      fallbacks += 1;
    });
    await closeWorkspace();
    expect(fallbacks).to.equal(1);
  });
});
