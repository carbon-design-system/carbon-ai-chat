/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { fixture, html, expect, oneEvent, aTimeout } from '@open-wc/testing';
import prefix from '../../../globals/settings.js';
import '../index.js';
import '../../message-byline/index.js';
import type CDSAIChatMessageItemShell from '../src/message-item-shell.js';
import type {
  MessageItemShellAnnounceDetail,
  MessageItemShellMoveFocusDetail,
} from '../src/message-item-shell.js';

const blockClass = `${prefix}-message-item-shell`;
const rowTypes = ['request', 'response'] as const;

/** Renders a shell of the given row type. */
function renderShell(rowType: (typeof rowTypes)[number]) {
  return fixture<CDSAIChatMessageItemShell>(html`
    <cds-aichat-message-item-shell row-type=${rowType}>
    </cds-aichat-message-item-shell>
  `);
}

describe('cds-aichat-message-item-shell', () => {
  rowTypes.forEach((rowType) => {
    describe(`row-type="${rowType}"`, () => {
      it('renders all four slots', async () => {
        const el = await renderShell(rowType);
        const root = el.shadowRoot!;

        expect(root.querySelector('slot[name="byline"]')).to.exist;
        expect(root.querySelector('slot:not([name])')).to.exist;
        expect(root.querySelector('slot[name="attachment"]')).to.exist;
        expect(root.querySelector('slot[name="footer"]')).to.exist;
      });

      it('wraps each slot in a div instead of using it as a direct child', async () => {
        const el = await renderShell(rowType);

        ['byline', 'content', 'attachment', 'footer'].forEach((name) => {
          const wrapper = el.shadowRoot!.querySelector(
            `.${blockClass}__${name}`
          )!;
          expect(wrapper).to.exist;
          expect(wrapper.tagName).to.equal('DIV');
          expect(wrapper.querySelector('slot')).to.exist;
        });
        expect(
          Array.from(el.shadowRoot!.children).some(
            (child) => child.tagName === 'SLOT'
          )
        ).to.be.false;
      });

      it('assigns slotted children to their slots', async () => {
        const el = await fixture<CDSAIChatMessageItemShell>(html`
          <cds-aichat-message-item-shell row-type=${rowType}>
            <span slot="byline" id="byline"></span>
            <span id="content"></span>
            <span slot="attachment" id="attachment"></span>
            <span slot="footer" id="footer"></span>
          </cds-aichat-message-item-shell>
        `);
        await el.updateComplete;

        const assigned = (selector: string) =>
          el
            .shadowRoot!.querySelector<HTMLSlotElement>(selector)!
            .assignedElements();

        expect(el.querySelector('#byline')).to.not.be.null;
        expect(assigned('slot[name="byline"]')[0].id).to.equal('byline');
        expect(assigned('slot:not([name])')[0].id).to.equal('content');
        expect(assigned('slot[name="attachment"]')[0].id).to.equal(
          'attachment'
        );
        expect(assigned('slot[name="footer"]')[0].id).to.equal('footer');
      });

      it('reflects hide-avatar without hiding the byline wrapper', async () => {
        const el = await renderShell(rowType);
        const wrapper = el.shadowRoot!.querySelector<HTMLElement>(
          `.${blockClass}__byline`
        )!;

        el.hideAvatar = true;
        await el.updateComplete;

        // The byline wrapper stays visible — only the avatar image inside is hidden.
        expect(getComputedStyle(wrapper).display).to.not.equal('none');
        expect(el.hasAttribute('hide-avatar')).to.be.true;
      });

      it('hides and shows the byline avatar', async () => {
        const el = await fixture<CDSAIChatMessageItemShell>(html`
          <cds-aichat-message-item-shell row-type=${rowType}>
            <cds-aichat-message-byline slot="byline" label="Assistant">
              <span slot="avatar" id="avatar"></span>
            </cds-aichat-message-byline>
          </cds-aichat-message-item-shell>
        `);
        const avatar = el.querySelector<HTMLElement>('#avatar')!;

        el.hideAvatar = true;
        await el.updateComplete;
        expect(avatar.hidden).to.be.true;

        el.hideAvatar = false;
        await el.updateComplete;
        expect(avatar.hidden).to.be.false;
      });

      it('hides the byline avatar when hide-avatar is set initially', async () => {
        const el = await fixture<CDSAIChatMessageItemShell>(html`
          <cds-aichat-message-item-shell row-type=${rowType} hide-avatar>
            <cds-aichat-message-byline slot="byline" label="Assistant">
              <span slot="avatar" id="avatar"></span>
            </cds-aichat-message-byline>
          </cds-aichat-message-item-shell>
        `);

        expect(el.querySelector<HTMLElement>('#avatar')!.hidden).to.be.true;
      });

      it('hides an avatar added to the byline after hide-avatar is set', async () => {
        const el = await fixture<CDSAIChatMessageItemShell>(html`
          <cds-aichat-message-item-shell row-type=${rowType} hide-avatar>
            <cds-aichat-message-byline slot="byline" label="Assistant">
            </cds-aichat-message-byline>
          </cds-aichat-message-item-shell>
        `);
        const avatar = document.createElement('span');
        avatar.slot = 'avatar';

        el.querySelector('cds-aichat-message-byline')!.append(avatar);
        await new Promise((resolve) => setTimeout(resolve));

        expect(avatar.hidden).to.be.true;
      });

      it('hides an avatar swapped into the avatar slot after hide-avatar is set', async () => {
        const el = await fixture<CDSAIChatMessageItemShell>(html`
          <cds-aichat-message-item-shell row-type=${rowType} hide-avatar>
            <cds-aichat-message-byline slot="byline" label="Assistant">
              <span id="avatar"></span>
            </cds-aichat-message-byline>
          </cds-aichat-message-item-shell>
        `);
        const avatar = el.querySelector<HTMLElement>('#avatar')!;

        avatar.slot = 'avatar';
        await new Promise((resolve) => setTimeout(resolve));

        expect(avatar.hidden).to.be.true;
      });
    });
  });

  it('reflects row-type', async () => {
    const el = await renderShell('response');
    expect(el.getAttribute('row-type')).to.equal('response');

    el.rowType = 'request';
    await el.updateComplete;
    expect(el.getAttribute('row-type')).to.equal('request');
  });

  describe('layout', () => {
    it('limits the row width unless full-width is set', async () => {
      const el = await renderShell('response');
      expect(getComputedStyle(el).maxInlineSize).to.not.equal('none');

      el.fullWidth = true;
      await el.updateComplete;
      expect(getComputedStyle(el).maxInlineSize).to.equal('none');

      el.fullWidth = false;
      await el.updateComplete;
      expect(getComputedStyle(el).maxInlineSize).to.not.equal('none');
    });

    it('aligns a response to the start and a request to the end', async () => {
      const response = await renderShell('response');
      const request = await renderShell('request');

      expect(getComputedStyle(response).alignItems).to.equal('flex-start');
      expect(getComputedStyle(request).alignItems).to.equal('flex-end');
    });

    it('reduces the response body inset when hide-avatar is set', async () => {
      const el = await renderShell('response');
      const body = el.shadowRoot!.querySelector<HTMLElement>(
        `.${blockClass}__body`
      )!;
      const withAvatar = getComputedStyle(body).paddingInlineStart;

      el.hideAvatar = true;
      await el.updateComplete;

      expect(getComputedStyle(body).paddingInlineStart).to.not.equal(
        withAvatar
      );
    });
  });

  (
    [
      ['fullWidth', 'full-width'],
      ['hideAvatar', 'hide-avatar'],
    ] as const
  ).forEach(([property, attribute]) => {
    it(`reflects ${property} as ${attribute}`, async () => {
      const el = await renderShell('response');
      expect(el.hasAttribute(attribute)).to.be.false;

      el[property] = true;
      await el.updateComplete;
      expect(el.hasAttribute(attribute)).to.be.true;

      el[property] = false;
      await el.updateComplete;
      expect(el.hasAttribute(attribute)).to.be.false;
    });
  });

  describe('focus handle', () => {
    const handleSelector = `.${blockClass}__focus-handle`;
    const moveEvent = `${blockClass}-move-focus`;
    const announceEvent = `${blockClass}-announce`;

    /** Renders a row with a label and content, and returns it with its handle. */
    async function renderRow() {
      const el = await fixture<CDSAIChatMessageItemShell>(html`
        <cds-aichat-message-item-shell
          row-type="response"
          focus-handle-label="Assistant said">
          <p>Hello <strong>world</strong></p>
          <p aria-hidden="true">Hidden text</p>
          <input id="field" />
        </cds-aichat-message-item-shell>
      `);
      const handle = el.shadowRoot!.querySelector<HTMLElement>(handleSelector)!;
      return { el, handle };
    }

    /** Presses a key on the handle and reports what the row fired. */
    function press(
      handle: HTMLElement,
      key: string,
      modifiers: KeyboardEventInit = {}
    ) {
      const moves: string[] = [];
      const announced: string[] = [];
      const row = handle.getRootNode() as ShadowRoot;
      const host = row.host;
      host.addEventListener(moveEvent, (e) =>
        moves.push(
          (e as CustomEvent<MessageItemShellMoveFocusDetail>).detail.direction
        )
      );
      host.addEventListener(announceEvent, (e) =>
        announced.push(
          (e as CustomEvent<MessageItemShellAnnounceDetail>).detail.message
        )
      );
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        composed: true,
        ...modifiers,
      });
      handle.dispatchEvent(event);
      return { moves, announced, prevented: event.defaultPrevented };
    }

    it('has an accessible name before it is ever focused', async () => {
      const { handle } = await renderRow();
      expect(handle.getAttribute('aria-label')).to.equal('Assistant said');
    });

    it('draws a focus ring only while the handle has focus', async () => {
      const { el, handle } = await renderRow();
      expect(getComputedStyle(handle).outlineStyle).to.equal('none');

      el.focusHandle();
      const ring = getComputedStyle(handle);
      expect(ring.outlineStyle).to.equal('solid');
      expect(ring.outlineWidth).to.equal('2px');

      handle.blur();
      expect(getComputedStyle(handle).outlineStyle).to.equal('none');
    });

    it('is not a tab stop and has the button role', async () => {
      const { handle } = await renderRow();
      expect(handle.getAttribute('tabindex')).to.equal('-1');
      expect(handle.getAttribute('role')).to.equal('button');
    });

    [
      ['ArrowUp', 'previous'],
      ['ArrowDown', 'next'],
      ['Escape', 'exit'],
    ].forEach(([key, direction]) => {
      it(`fires move-focus "${direction}" on ${key} and prevents the default`, async () => {
        const { handle } = await renderRow();
        const result = press(handle, key);
        expect(result.moves).to.deep.equal([direction]);
        expect(result.prevented).to.be.true;
      });
    });

    ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'].forEach((modifier) => {
      it(`ignores arrows with ${modifier}`, async () => {
        const { handle } = await renderRow();
        ['ArrowUp', 'ArrowDown', 'Escape', 'Enter'].forEach((key) => {
          const result = press(handle, key, { [modifier]: true });
          expect(result.moves).to.deep.equal([]);
          expect(result.announced).to.deep.equal([]);
          expect(result.prevented).to.be.false;
        });
      });
    });

    it('leaves Home and End alone', async () => {
      const { handle } = await renderRow();
      ['Home', 'End'].forEach((key) => {
        const result = press(handle, key);
        expect(result.moves).to.deep.equal([]);
        expect(result.prevented).to.be.false;
      });
    });

    it('ignores arrow keys typed in content inside the row', async () => {
      const { el } = await renderRow();
      const moves: string[] = [];
      el.addEventListener(moveEvent, (e) =>
        moves.push(
          (e as CustomEvent<MessageItemShellMoveFocusDetail>).detail.direction
        )
      );
      const field = el.querySelector<HTMLInputElement>('#field')!;
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      field.dispatchEvent(event);
      expect(moves).to.deep.equal([]);
      expect(event.defaultPrevented).to.be.false;
    });

    ['Enter', ' '].forEach((key) => {
      it(`announces the label on ${key === ' ' ? 'Space' : key} and prevents scrolling`, async () => {
        const { el, handle } = await renderRow();
        el.focusHandle();
        const result = press(handle, key);
        expect(result.announced).to.deep.equal(['Assistant said Hello world']);
        expect(result.prevented).to.be.true;
      });
    });

    it('announces the label on click', async () => {
      const { el, handle } = await renderRow();
      el.focusHandle();
      setTimeout(() => handle.click());
      const event = await oneEvent(el, announceEvent);
      expect(event.detail.message).to.equal('Assistant said Hello world');
    });

    it('focusHandle labels the handle with the lead-in then the content, and focuses it', async () => {
      const { el, handle } = await renderRow();
      const focused = el.focusHandle();
      expect(focused).to.be.true;
      expect(el.shadowRoot!.activeElement).to.equal(handle);
      expect(handle.getAttribute('aria-label')).to.equal(
        'Assistant said Hello world'
      );
    });

    it('focusHandle leaves out content that is aria-hidden', async () => {
      const { el, handle } = await renderRow();
      el.focusHandle();
      expect(handle.getAttribute('aria-label')).to.not.include('Hidden text');
    });

    it('focusHandle reports failure when the row is hidden', async () => {
      const { el } = await renderRow();
      el.style.display = 'none';
      expect(el.focusHandle()).to.be.false;
    });

    it('focusHandle reports failure before the row has rendered', () => {
      const el = document.createElement('cds-aichat-message-item-shell');
      expect((el as CDSAIChatMessageItemShell).focusHandle()).to.be.false;
    });

    it('hides the byline and body from assistive tech only while the handle has focus', async () => {
      const { el, handle } = await renderRow();
      const hidden = () =>
        ['byline', 'body'].map((name) =>
          el
            .shadowRoot!.querySelector(`.${blockClass}__${name}`)!
            .getAttribute('aria-hidden')
        );
      expect(hidden()).to.deep.equal([null, null]);

      el.focusHandle();
      expect(hidden()).to.deep.equal(['true', 'true']);

      handle.blur();
      await aTimeout(0);
      expect(hidden()).to.deep.equal([null, null]);
    });
  });
});
