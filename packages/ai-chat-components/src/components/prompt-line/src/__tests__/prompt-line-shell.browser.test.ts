/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Layout-only smoke tests for `<cds-aichat-prompt-line-shell>`. The shell is
 * pure chrome — five named slots, the `rounded` reflection, and a
 * `--has-message-actions` class toggled by the `message-actions` slot's
 * occupancy. Editor / autocomplete / send-gating behaviors are covered by
 * the prompt-line, send-control, and consumer-level tests.
 */

import { expect, fixture, html, waitUntil } from '@open-wc/testing';

import '../../../file-uploads/index.js';
import '../error-message.js';
import '../prompt-line-shell.js';
import type PromptLineShellElement from '../prompt-line-shell.js';
import { FileStatusValue } from '../types.js';

describe('<cds-aichat-prompt-line-shell>', () => {
  it('keeps collapsed message actions below the input row under a page margin reset', async () => {
    const container: HTMLElement = await fixture(html`
      <div>
        <style>
          div {
            margin: 0;
          }
        </style>
        <cds-aichat-prompt-line-shell>
          <div slot="message-actions"><button>Attach</button></div>
          <div slot="editor">Message</div>
        </cds-aichat-prompt-line-shell>
      </div>
    `);
    const el = container.querySelector(
      'cds-aichat-prompt-line-shell'
    ) as PromptLineShellElement;
    await el.updateComplete;

    const row = el.shadowRoot!.querySelector(
      '.cds-aichat--input-text-and-actions'
    ) as HTMLElement;
    const actions = el.querySelector('[slot="message-actions"]') as HTMLElement;

    expect(
      actions.getBoundingClientRect().top - row.getBoundingClientRect().top
    ).to.be.closeTo(12, 0.5);
  });

  it('renders the layout chrome with named slots', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const slotNames = Array.from(
      el.shadowRoot?.querySelectorAll('slot') ?? []
    ).map((s) => s.getAttribute('name'));

    expect(slotNames).to.include('editor');
    expect(slotNames).to.include('message-actions');
    expect(slotNames).to.include('file-uploads');
    expect(slotNames).to.include('autocomplete-content');
    expect(slotNames).to.include('field-messaging');
    expect(slotNames).to.include('send-control');
  });

  it('does not render a fallback prompt-line in the editor slot', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const fallback = el.shadowRoot?.querySelector('cds-aichat-prompt-line');
    expect(fallback).to.equal(null);
  });

  it('reflects the `rounded` boolean property to attribute', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;
    expect(el.hasAttribute('rounded')).to.equal(false);

    el.rounded = true;
    await el.updateComplete;
    expect(el.hasAttribute('rounded')).to.equal(true);
  });

  it('reflects the `expanded` boolean property to attribute', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;
    expect(el.hasAttribute('expanded')).to.equal(false);

    el.expanded = true;
    await el.updateComplete;
    expect(el.hasAttribute('expanded')).to.equal(true);
  });

  it('toggles the `--expanded` container class with the `expanded` property', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const container = el.shadowRoot?.querySelector(
      '.cds-aichat--input-container'
    ) as HTMLElement;
    expect(
      container.classList.contains('cds-aichat--input-container--expanded')
    ).to.equal(false);

    el.expanded = true;
    await el.updateComplete;
    expect(
      container.classList.contains('cds-aichat--input-container--expanded')
    ).to.equal(true);

    el.expanded = false;
    await el.updateComplete;
    expect(
      container.classList.contains('cds-aichat--input-container--expanded')
    ).to.equal(false);
  });

  it('toggles the `--has-message-actions` class when message-actions slot is filled', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const container = el.shadowRoot?.querySelector(
      '.cds-aichat--input-container'
    ) as HTMLElement;
    expect(
      container.classList.contains(
        'cds-aichat--input-container--has-message-actions'
      )
    ).to.equal(false);

    const action = document.createElement('button');
    action.setAttribute('slot', 'message-actions');
    el.appendChild(action);
    // slotchange is async — wait one microtask.
    await Promise.resolve();
    await el.updateComplete;

    expect(
      container.classList.contains(
        'cds-aichat--input-container--has-message-actions'
      )
    ).to.equal(true);

    el.removeChild(action);
    await Promise.resolve();
    await el.updateComplete;

    expect(
      container.classList.contains(
        'cds-aichat--input-container--has-message-actions'
      )
    ).to.equal(false);
  });

  it('ignores writeable passthrough slots when toggling `--has-message-actions`', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const container = el.shadowRoot?.querySelector(
      '.cds-aichat--input-container'
    ) as HTMLElement;

    // A passthrough alone (marked) must not count as real action content.
    const passthrough = document.createElement('div');
    passthrough.setAttribute('slot', 'message-actions');
    passthrough.setAttribute('data-prompt-line-slot', '');
    el.appendChild(passthrough);
    await Promise.resolve();
    await el.updateComplete;

    expect(
      container.classList.contains(
        'cds-aichat--input-container--has-message-actions'
      )
    ).to.equal(false);

    // A real action alongside the passthrough flips the class on.
    const action = document.createElement('button');
    action.setAttribute('slot', 'message-actions');
    el.appendChild(action);
    await Promise.resolve();
    await el.updateComplete;

    expect(
      container.classList.contains(
        'cds-aichat--input-container--has-message-actions'
      )
    ).to.equal(true);
  });

  it('reconciles a stale `--has-message-actions` against the settled assignment on the next render', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const container = el.shadowRoot?.querySelector(
      '.cds-aichat--input-container'
    ) as HTMLElement;
    const hasMessageActions = () =>
      container.classList.contains(
        'cds-aichat--input-container--has-message-actions'
      );

    // A real action turns the padding treatment on.
    const action = document.createElement('button');
    action.setAttribute('slot', 'message-actions');
    el.appendChild(action);
    await Promise.resolve();
    await el.updateComplete;
    expect(hasMessageActions()).to.equal(true);

    // It becomes a passthrough via an attribute-only change, which emits no
    // `slotchange`, so the slotchange-driven snapshot is now stale (a stand-in
    // for the transient miscount an async/runtime projection can leave behind).
    action.setAttribute('data-prompt-line-slot', '');
    expect(hasMessageActions()).to.equal(true);

    // Any subsequent render reconciles against the settled assignment.
    el.requestUpdate();
    await el.updateComplete;
    await el.updateComplete;
    expect(hasMessageActions()).to.equal(false);
  });

  it('renders consumer-slotted children inside their named slots', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell>
        <div slot="editor" id="my-editor"></div>
        <div slot="send-control" id="my-send"></div>
        <div slot="field-messaging" id="my-msg"></div>
      </cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    for (const name of ['editor', 'send-control', 'field-messaging']) {
      const child = el.querySelector(`[slot="${name}"]`)!;
      const slot = el.shadowRoot!.querySelector(`slot[name="${name}"]`);
      expect(slot, name).to.exist;
      expect(child.assignedSlot, name).to.equal(slot);
    }
  });

  it('exposes a `prompt-container` CSS part on the input container', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
    `);
    await el.updateComplete;

    const container = el.shadowRoot?.querySelector(
      '[part~="prompt-container"]'
    ) as HTMLElement | null;
    expect(container).to.not.equal(null);
    expect(
      container!.classList.contains('cds-aichat--input-container')
    ).to.equal(true);
  });

  it('applies --cds-aichat-prompt-border to the input container', async () => {
    const el: PromptLineShellElement = await fixture(html`
      <div>
        <style>
          cds-aichat-prompt-line-shell {
            --cds-aichat-prompt-border: 2px solid rgb(255, 0, 0);
          }
        </style>
        <cds-aichat-prompt-line-shell></cds-aichat-prompt-line-shell>
      </div>
    `).then(
      (wrapper) =>
        wrapper.querySelector(
          'cds-aichat-prompt-line-shell'
        ) as PromptLineShellElement
    );
    await el.updateComplete;

    const container = el.shadowRoot?.querySelector(
      '.cds-aichat--input-container'
    ) as HTMLElement;
    const style = getComputedStyle(container);
    expect(style.borderTopWidth).to.equal('2px');
    expect(style.borderTopColor).to.equal('rgb(255, 0, 0)');
  });

  it('fades files and errors into its own background, not the page background', async () => {
    const uploads = ['alpha', 'bravo', 'charlie', 'delta'].map((id) => ({
      id,
      file: new File(['x'], `${id}-with-a-long-file-name.txt`),
      status: FileStatusValue.EDIT,
    }));
    // The two tokens differ in Gray 10 and Gray 90.
    const el: PromptLineShellElement = await fixture(html`
      <cds-aichat-prompt-line-shell
        style="display: block; inline-size: 400px; --cds-background: rgb(1, 1, 1); --cds-chat-prompt-background: rgb(2, 2, 2)">
        <cds-aichat-file-uploads
          slot="file-uploads"
          .uploads=${uploads}></cds-aichat-file-uploads>
        <cds-aichat-error-message
          slot="field-messaging"
          title="Error"
          description="Too long"></cds-aichat-error-message>
      </cds-aichat-prompt-line-shell>
    `);
    // The fades are pseudo-elements, which only the internal markup reaches.
    const fade = (host: string, selector: string) => {
      const target = el
        .querySelector(host)
        ?.shadowRoot?.querySelector(selector);
      return target ? getComputedStyle(target, '::after').backgroundImage : '';
    };
    const files = () =>
      fade(
        'cds-aichat-file-uploads',
        '.cds-aichat--file-uploads-gradient-wrapper--overflow'
      );

    await waitUntil(files, 'the files should overflow');
    expect(files()).to.include('rgb(2, 2, 2)');
    expect(
      fade(
        'cds-aichat-error-message',
        '.cds-aichat-error-message__text-overflow-gradient'
      )
    ).to.include('rgb(2, 2, 2)');
  });

  it('leaves the error outline in place when a prompt border is set', async () => {
    const wrapper: HTMLElement = await fixture(html`
      <div>
        <style>
          cds-aichat-prompt-line-shell {
            --cds-aichat-prompt-border: 2px solid rgb(255, 0, 0);
          }
        </style>
        <cds-aichat-prompt-line-shell has-error></cds-aichat-prompt-line-shell>
      </div>
    `);
    const el = wrapper.querySelector(
      'cds-aichat-prompt-line-shell'
    ) as PromptLineShellElement;
    await el.updateComplete;

    const style = getComputedStyle(
      el.shadowRoot!.querySelector('.cds-aichat--input-container')!
    );
    expect(style.borderTopWidth).to.equal('2px');
    expect(style.outlineStyle).to.equal('solid');
    expect(style.outlineWidth).to.equal('1px');
    expect(style.outlineColor).to.not.equal('rgba(0, 0, 0, 0)');
  });

  it('leaves the focus outline in place when a prompt border is set', async () => {
    const wrapper: HTMLElement = await fixture(html`
      <div>
        <style>
          cds-aichat-prompt-line-shell {
            --cds-aichat-prompt-border: 2px solid rgb(255, 0, 0);
          }
        </style>
        <cds-aichat-prompt-line-shell>
          <input slot="editor" id="editor" />
        </cds-aichat-prompt-line-shell>
      </div>
    `);
    const el = wrapper.querySelector(
      'cds-aichat-prompt-line-shell'
    ) as PromptLineShellElement;
    await el.updateComplete;
    const container = el.shadowRoot!.querySelector(
      '.cds-aichat--input-container'
    ) as HTMLElement;
    expect(getComputedStyle(container).outlineColor).to.equal(
      'rgba(0, 0, 0, 0)'
    );

    (wrapper.querySelector('#editor') as HTMLInputElement).focus();

    const style = getComputedStyle(container);
    expect(style.borderTopWidth).to.equal('2px');
    expect(style.outlineColor).to.not.equal('rgba(0, 0, 0, 0)');
  });
});
