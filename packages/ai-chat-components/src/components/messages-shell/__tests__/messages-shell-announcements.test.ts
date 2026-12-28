/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { aTimeout, expect, fixture, waitUntil } from '@open-wc/testing';
import { html, render, type TemplateResult } from 'lit';
import prefix from '../../../globals/settings.js';
import { mountAriaAnnouncer } from '../../../globals/utils/aria-announcer-manager.js';
import '../index.js';
import '../../message-item-shell/index.js';
import '../../markdown/index.js';
import '../../aichat-system-message/index.js';
import type CDSAIChatMessagesShell from '../src/messages-shell.js';
import type CDSAIChatMessageItemShell from '../../message-item-shell/src/message-item-shell.js';

const blockClass = `${prefix}-aichat-messages-shell`;
const STARTED = 'Assistant is responding';
const SAID = 'Assistant said';

/** Longer than the announcer's 250 ms delay plus a markdown render. */
const SETTLED_MS = 500;

interface Row {
  id?: string;
  message?: string;
  type?: 'request' | 'response';
  label?: string;
  streaming?: boolean;
  history?: boolean;
  className?: string;
  /** Adds `data-aichat-response`. */
  marked?: boolean;
  content?: unknown;
}

function rowTemplate(row: Row): TemplateResult {
  const { id, message, type = 'response', label = SAID } = row;
  return html`<cds-aichat-message-item-shell
    id=${id ?? ''}
    data-message-id=${message ?? id ?? ''}
    class=${row.className ?? ''}
    row-type=${type}
    ?data-aichat-response=${row.marked}
    focus-handle-label=${type === 'request' ? 'You said' : label}
    ?data-aichat-streaming=${row.streaming}
    ?data-aichat-history=${row.history}
    >${row.content ?? `Text ${id}`}</cds-aichat-message-item-shell
  >`;
}

/** Records every text written to the live regions under `root`. */
function listen(root: ParentNode): string[] {
  const heard: string[] = [];
  root.querySelectorAll('[aria-live]').forEach((region) => {
    new MutationObserver(() => {
      if (region.textContent) {
        heard.push(region.textContent);
      }
    }).observe(region, { childList: true, characterData: true, subtree: true });
  });
  return heard;
}

interface ListOptions {
  announcements?: 'on' | 'off';
  phrase?: string;
  error?: unknown;
}

/** Renders a list that `show` redraws, the way an app does. */
async function renderList(rows: Row[] = [], options: ListOptions = {}) {
  const box = await fixture<HTMLElement>(html`<div></div>`);
  let current = { announcements: 'on', phrase: STARTED, ...options };
  const show = (next: Row[], changes: ListOptions = {}) => {
    current = { ...current, ...changes };
    render(
      html`<cds-aichat-messages-shell
        .announcements=${current.announcements as 'on' | 'off'}
        streaming-announcement=${current.phrase}>
        ${next.map(rowTemplate)}
        ${
          current.error === undefined
            ? ''
            : html`<div slot="error">${current.error}</div>`
        }
      </cds-aichat-messages-shell>`,
      box
    );
  };
  show(rows);
  const el = box.querySelector<CDSAIChatMessagesShell>(
    'cds-aichat-messages-shell'
  )!;
  await el.updateComplete;
  const heard = listen(el.shadowRoot!);
  await aTimeout(0);
  return { el, box, show, heard };
}

const regionText = (el: Element) =>
  Array.from(el.shadowRoot!.querySelectorAll('[aria-live]'))
    .map((region) => region.textContent)
    .join('');

/** Presses Enter on a row, which asks the list to read it again. */
function pressEnter(el: Element, id: string) {
  const row = el.querySelector<CDSAIChatMessageItemShell>(`#${id}`)!;
  row.focusHandle();
  row
    .shadowRoot!.querySelector('[role="button"]')!
    .dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
}

describe(`${blockClass} announcements`, () => {
  describe('replies', () => {
    it('reads a finished reply once, speaker first', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'a' }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'a', content: 'Text changed later' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text a`]);
    });

    it('reads a reply marked only with data-aichat-response, on any element', async () => {
      const { el, heard } = await renderList();
      const row = document.createElement('div');
      row.setAttribute('data-aichat-response', '');
      row.setAttribute('focus-handle-label', SAID);
      row.textContent = 'A plain row';
      el.append(row);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} A plain row`]);
    });

    it('announces a stream once at its start, then reads the whole reply at its end', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'a', streaming: true, content: 'One' }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'a', streaming: true, content: 'One two' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([STARTED]);
      show([{ id: 'a', content: 'One two three' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([STARTED, `${SAID} One two three`]);
    });

    it('says nothing at the start of a stream without a phrase', async () => {
      const { show, heard } = await renderList([], { phrase: '' });
      show([{ id: 'a', streaming: true }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([]);
    });

    it('says the speaker and the phrase once for the items of one message', async () => {
      const { show, heard } = await renderList();
      const first = { id: 'a', message: 'm' };
      const second = { id: 'b', message: 'm' };
      show([{ ...first, streaming: true }]);
      await aTimeout(SETTLED_MS);
      show([first, { ...second, streaming: true }]);
      await aTimeout(SETTLED_MS);
      show([first, second]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([STARTED, `${SAID} Text a`, 'Text b']);
    });

    it('reads replies in the order of the list, even when the first draws last', async () => {
      const { show, heard } = await renderList();
      const slow = document.createElement('span');
      Object.assign(slow, {
        updateComplete: aTimeout(100).then(() => {
          slow.textContent = 'Slow one';
        }),
      });
      show([
        { id: 'a', content: slow },
        { id: 'b', content: 'Quick two' },
      ]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Slow one ${SAID} Quick two`]);
    });

    it('does not read a reply again when its final form has a new id', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'stream-a', message: 'm' }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'final-a', message: 'm', content: 'Reworded' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text stream-a`]);
    });

    it('still reads a new item that replaces one of the same message while it streams', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'a', message: 'm' }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'b', message: 'm', streaming: true }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'b', message: 'm' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text a`, STARTED, 'Text b']);
    });

    it('reads a reply that takes over the element of another', async () => {
      const { el, heard } = await renderList();
      const row = document.createElement('div');
      row.id = 'a';
      row.setAttribute('data-aichat-response', '');
      row.textContent = 'Text a';
      el.append(row);
      await aTimeout(SETTLED_MS);
      el.append(document.createElement('hr'));
      await aTimeout(0);
      row.id = 'b';
      row.textContent = 'Text b';
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal(['Text a', 'Text b']);
    });

    it('reads a welcome with the same id again after the list was emptied', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'welcome' }]);
      await aTimeout(SETTLED_MS);
      show([]);
      await aTimeout(0);
      show([{ id: 'welcome' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([
        `${SAID} Text welcome`,
        `${SAID} Text welcome`,
      ]);
    });

    it('reads a row with nested items once', async () => {
      const { show, heard } = await renderList();
      show([
        {
          id: 'card',
          content: html`<div>
            <h3>Title</h3>
            <p>Body</p>
          </div>`,
        },
      ]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Title Body`]);
    });

    it('waits for text when a finished row is empty', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'a', content: '' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([]);
      show([{ id: 'a', content: 'Late text' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Late text`]);
    });

    it('waits for text that a child draws in its shadow root', async () => {
      const { show, heard } = await renderList();
      const child = document.createElement('div');
      const shadow = child.attachShadow({ mode: 'open' });
      show([{ id: 'a', content: child }]);
      await aTimeout(SETTLED_MS);
      shadow.innerHTML = '<p>Drawn late</p>';
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Drawn late`]);
    });

    it('reads a markdown reply in full', async () => {
      const { show, heard } = await renderList();
      const markdown = (text: string) =>
        html`<cds-aichat-markdown .markdown=${text}></cds-aichat-markdown>`;
      show([{ id: 'a', streaming: true, content: markdown('Hello') }]);
      await aTimeout(20);
      show([{ id: 'a', content: markdown('Hello **bold** and the end') }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([
        `${STARTED} ${SAID} Hello bold and the end`,
      ]);
    });

    for (const [name, block, text] of [
      ['table', '| Item | Price |\n| --- | --- |\n| Tea | 4 |', 'Tea'],
      ['code block', '```js\nlet total = 4;\n```', 'total'],
    ]) {
      it(`waits for a ${name} whose code loads late`, async () => {
        const { show, heard } = await renderList();
        const markdown = `Before\n\n${block}\n\nAfter`;
        show([
          {
            id: 'a',
            content: html`<cds-aichat-markdown
              .markdown=${markdown}></cds-aichat-markdown>`,
          },
        ]);
        await waitUntil(() => heard.length > 0, 'nothing was read', {
          timeout: 5000,
        });
        await aTimeout(SETTLED_MS);
        expect(heard).to.have.length(1);
        expect(heard[0]).to.match(
          new RegExp(`^${SAID} Before .*${text}.* After$`)
        );
      });
    }

    it('does not wait forever for an element that never finishes rendering', async () => {
      const { show, heard } = await renderList();
      const stuck = Object.assign(document.createElement('span'), {
        updateComplete: new Promise(() => {}),
      });
      show([{ id: 'a', content: html`Text a ${stuck}` }]);
      await aTimeout(3000 + SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text a`]);
    });

    it('keeps its time limit while other rows arrive', async () => {
      const { show, heard } = await renderList();
      const stuck = Object.assign(document.createElement('span'), {
        updateComplete: new Promise(() => {}),
      });
      const rows: Row[] = [{ id: 'a', content: html`Text a ${stuck}` }];
      for (let i = 0; i < 8; i++) {
        show([...rows]);
        await aTimeout(SETTLED_MS);
        rows.push({ id: `mine-${i}`, type: 'request' });
      }
      expect(heard).to.deep.equal([`${SAID} Text a`]);
    });

    it('says the speaker on the first row of a message that has a label', async () => {
      const { show, heard } = await renderList();
      const first = { id: 'a', message: 'm', label: '' };
      show([first]);
      await aTimeout(SETTLED_MS);
      show([first, { id: 'b', message: 'm' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal(['Text a', `${SAID} Text b`]);
    });

    it('reads a row hidden by CSS only once it shows', async () => {
      const { box, show, heard } = await renderList();
      const style = document.createElement('style');
      style.textContent = '.gone { display: none; }';
      box.before(style);
      show([{ id: 'a', className: 'gone' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([]);
      show([{ id: 'a' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text a`]);
      style.remove();
    });

    it('reads a human agent with the label the app gave the row', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'a', label: 'Ana said' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal(['Ana said Text a']);
    });
  });

  describe('what it leaves out', () => {
    it('never reads history, even when it is updated', async () => {
      const { show, heard } = await renderList();
      const old = { id: 'old', history: true };
      show([old, { id: 'old2', history: true, streaming: true }]);
      await aTimeout(SETTLED_MS);
      show([
        { ...old, content: 'Rewritten' },
        { id: 'old2', history: true },
        { id: 'new' },
      ]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text new`]);
    });

    it('does not read the user message back', async () => {
      const { show, heard } = await renderList();
      const mine: Row = { id: 'mine', type: 'request', marked: true };
      show([mine]);
      await aTimeout(SETTLED_MS);
      show([mine, { id: 'a' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text a`]);
    });

    it('leaves a system message to its own status role', async () => {
      const { el, heard } = await renderList();
      const note = document.createElement('cds-aichat-system-message');
      note.setAttribute('data-aichat-response', '');
      note.textContent = 'Ana joined';
      el.append(note);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([]);
    });

    it('does not read rows that were there when it first rendered', async () => {
      const { show, heard } = await renderList([{ id: 'a' }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'a' }, { id: 'b' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text b`]);
    });

    it('reads nothing old after it is moved or shown again', async () => {
      const { el, box, show, heard } = await renderList();
      show([{ id: 'a' }]);
      await aTimeout(SETTLED_MS);
      const other = await fixture<HTMLElement>(html`<div></div>`);
      other.append(el);
      await aTimeout(SETTLED_MS);
      expect(regionText(el)).to.equal('');
      el.remove();
      await aTimeout(0);
      box.append(el);
      el.style.display = 'none';
      await aTimeout(0);
      el.style.display = '';
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text a`]);
    });
  });

  describe('errors', () => {
    it('reads an error once, again when its text changes, and again when it returns', async () => {
      const { show, heard } = await renderList();
      show([], { error: 'Send failed' });
      await aTimeout(SETTLED_MS);
      show([], { error: 'Send failed' });
      await aTimeout(SETTLED_MS);
      show([{ id: 'a' }], { error: 'Send failed' });
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal(['Send failed', `${SAID} Text a`]);
      show([], { error: 'Still offline' });
      await aTimeout(SETTLED_MS);
      show([], { error: undefined });
      await aTimeout(SETTLED_MS);
      show([], { error: 'Still offline' });
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([
        'Send failed',
        `${SAID} Text a`,
        'Still offline',
        'Still offline',
      ]);
    });

    it('reads an error that the app shows by removing hidden', async () => {
      const { el, heard } = await renderList();
      const error = document.createElement('div');
      error.slot = 'error';
      error.hidden = true;
      error.textContent = 'Send failed';
      el.append(error);
      for (let i = 0; i < 2; i++) {
        await aTimeout(SETTLED_MS);
        error.hidden = false;
        await aTimeout(SETTLED_MS);
        error.hidden = true;
      }
      expect(heard).to.deep.equal(['Send failed', 'Send failed']);
    });

    it('does not read an error that was there when it first rendered', async () => {
      const { show, heard } = await renderList([], { error: 'Old error' });
      await aTimeout(SETTLED_MS);
      show([], { error: 'New error' });
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal(['New error']);
    });
  });

  describe('the announcements property', () => {
    for (const announcements of ['off', undefined] as const) {
      it(`says nothing about arrivals when it is ${announcements}, and still repeats a row on Enter`, async () => {
        const { el, show, heard } = await renderList([], { announcements });
        show([{ id: 'a' }, { id: 'b', streaming: true }], { error: 'Failed' });
        await aTimeout(SETTLED_MS);
        expect(heard).to.deep.equal([]);
        pressEnter(el, 'a');
        await aTimeout(SETTLED_MS);
        expect(heard).to.deep.equal([`${SAID} Text a`]);
      });
    }

    for (const delay of [0, 100]) {
      it(`drops a reply that is waiting when it turns off ${delay} ms after it arrives`, async () => {
        const { el, show, heard } = await renderList();
        show([{ id: 'a' }]);
        await aTimeout(SETTLED_MS);
        show([{ id: 'a' }, { id: 'b' }]);
        await aTimeout(delay);
        show([{ id: 'a' }, { id: 'b' }], { announcements: 'off' });
        await aTimeout(SETTLED_MS);
        expect(heard).to.deep.equal([`${SAID} Text a`]);
        expect(regionText(el)).to.equal('');
      });
    }

    it('reads nothing old when it turns on, except a stream that ends later', async () => {
      const { show, heard } = await renderList([], {
        announcements: 'off',
        error: 'Old error',
      });
      show([{ id: 'a' }, { id: 'b', streaming: true }]);
      await aTimeout(SETTLED_MS);
      show([{ id: 'a' }, { id: 'b', streaming: true }], {
        announcements: 'on',
      });
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([]);
      show([{ id: 'a' }, { id: 'b' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([`${SAID} Text b`]);
    });

    it('reads a stream that reuses an id it read before it was turned off', async () => {
      const { show, heard } = await renderList();
      show([{ id: 'welcome' }]);
      await aTimeout(SETTLED_MS);
      show([], { announcements: 'off' });
      await aTimeout(0);
      const streaming = [{ id: 'welcome', streaming: true }];
      show(streaming);
      await aTimeout(0);
      show(streaming, { announcements: 'on' });
      await aTimeout(0);
      show([{ id: 'welcome' }]);
      await aTimeout(SETTLED_MS);
      expect(heard).to.deep.equal([
        `${SAID} Text welcome`,
        `${SAID} Text welcome`,
      ]);
    });

    it('delivers a text once when the list is off and the app announces it', async () => {
      const { show, heard } = await renderList([], { announcements: 'off' });
      const container = await fixture<HTMLElement>(html`<div></div>`);
      const announcer = mountAriaAnnouncer(container);
      const appHeard = listen(container);
      show([{ id: 'a' }]);
      announcer.announce('Reply: Text a');
      await aTimeout(SETTLED_MS);
      expect([...heard, ...appHeard]).to.deep.equal(['Reply: Text a']);
      announcer.disconnect();
    });
  });

  it('uses the announcer it is given, and leaves it working when removed', async () => {
    const { el, show, heard } = await renderList();
    const container = await fixture<HTMLElement>(html`<div></div>`);
    const announcer = mountAriaAnnouncer(container, { politeCount: 3 });
    const appHeard = listen(container);
    el.announcer = announcer;
    show([{ id: 'a' }]);
    await aTimeout(SETTLED_MS);
    pressEnter(el, 'a');
    await aTimeout(SETTLED_MS);
    expect(appHeard).to.deep.equal([`${SAID} Text a`, `${SAID} Text a`]);
    expect(heard).to.deep.equal([]);
    el.remove();
    announcer.announce('Still here');
    await aTimeout(SETTLED_MS);
    expect(appHeard.at(-1)).to.equal('Still here');
    announcer.disconnect();
  });

  it('rotates through three polite regions', async () => {
    const { el } = await renderList();
    expect(
      el.shadowRoot!.querySelectorAll('[aria-live="polite"]').length
    ).to.equal(3);
  });
});
