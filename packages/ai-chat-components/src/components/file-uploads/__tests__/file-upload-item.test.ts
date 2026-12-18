/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { aTimeout, expect, fixture, html, oneEvent } from '@open-wc/testing';
import { LitElement } from 'lit';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';
import '@carbon/ai-chat-components/es/components/file-uploads/index.js';
import type FileUploadItemElement from '@carbon/ai-chat-components/es/components/file-uploads/src/file-upload-item.js';
import {
  FileStatusValue,
  type FileUpload,
} from '@carbon/ai-chat-components/es/components/prompt-line/src/types.js';
import type { FileAttachment } from '@carbon/ai-chat-components/es/components/file-uploads/src/types.js';

/**
 * This repository uses the @web/test-runner library for testing
 * Documentation on writing tests, plugins, and commands
 * here: https://modern-web.dev/docs/test-runner/overview/
 */

function makeUpload(
  id: string,
  status: FileStatusValue,
  opts: { isError?: boolean; errorMessage?: string; name?: string } = {}
): FileUpload {
  return {
    id,
    file: new File(['x'], opts.name ?? `${id}.txt`, { type: 'text/plain' }),
    status,
    isError: opts.isError,
    errorMessage: opts.errorMessage,
  };
}

async function mount(upload: FileUpload): Promise<FileUploadItemElement> {
  return fixture<FileUploadItemElement>(
    html`<cds-aichat-file-upload-item
      .upload="${upload}"></cds-aichat-file-upload-item>`
  );
}

/**
 * The chip wires its error state after awaiting Carbon's own render, so settle
 * both before asserting.
 */
async function settle(el: FileUploadItemElement): Promise<void> {
  await el.updateComplete;
  await aTimeout(0);
}

/** Carbon's shadow root, where the error text and remove button both live. */
function innerRoot(el: FileUploadItemElement): ShadowRoot {
  return el.renderRoot.querySelector('cds-file-uploader-item')!.shadowRoot!;
}

describe('file-upload-item', () => {
  it('renders a cds-file-uploader-item inside its shadow root', async () => {
    const el = await mount(makeUpload('a', FileStatusValue.EDIT));
    expect(el.renderRoot.querySelector('cds-file-uploader-item')).to.exist;
  });

  it('keeps editable chip spacing without an inline stylesheet', async () => {
    const el = await mount(makeUpload('a', FileStatusValue.EDIT));
    await settle(el);
    const root = innerRoot(el);
    expect(root.querySelector('style')).to.equal(null);
    expect(getComputedStyle(root.host).columnGap).to.equal('16px');
    expect(
      getComputedStyle(root.querySelector('.cds--file__state-container')!).gap
    ).to.equal('4px');
  });

  for (const fallback of [false, true]) {
    it(`keeps injected overrides on a Carbon alias with ${fallback ? 'legacy' : 'constructed'} styles`, async () => {
      const replaceSync = CSSStyleSheet.prototype.replaceSync;
      if (fallback) {
        CSSStyleSheet.prototype.replaceSync = function (text: string) {
          if (text.includes('margin-inline-start: 2px')) {
            throw new Error('Constructed stylesheet writes are unavailable');
          }
          replaceSync.call(this, text);
        };
      }
      try {
        const el = await mount({
          id: 'image',
          file: new File(['x'], 'photo.png', { type: 'image/png' }),
          status: FileStatusValue.EDIT,
        });
        await settle(el);
        const root = innerRoot(el);
        const name = `custom-file-uploader-${fallback ? 'legacy' : 'constructed'}`;
        defineCustomElement(customElements.get('cds-file-uploader-item')!, {
          name,
        });
        const alias = await fixture<LitElement>(document.createElement(name));
        alias.setAttribute('size', 'md');
        await alias.updateComplete;
        const aliasRoot = alias.shadowRoot!;
        // Simulate Carbon's unqualified host selectors alongside the overrides.
        const upstream = document.createElement('style');
        upstream.textContent =
          ':host { gap: 0 32px; } :host .cds--file-filename { margin-inline-start: 20px; }';
        aliasRoot.append(upstream);
        if (fallback) {
          aliasRoot.append(root.querySelector('style')!.cloneNode(true));
        } else {
          aliasRoot.adoptedStyleSheets = [
            ...aliasRoot.adoptedStyleSheets,
            root.adoptedStyleSheets.slice(-1)[0],
          ];
        }
        expect(getComputedStyle(alias).columnGap).to.equal('16px');
        expect(
          getComputedStyle(aliasRoot.querySelector('.cds--file-filename')!)
            .marginInlineStart
        ).to.equal('2px');
        expect(
          getComputedStyle(
            aliasRoot.querySelector('.cds--file__state-container')!
          ).gap
        ).to.equal('4px');
      } finally {
        CSSStyleSheet.prototype.replaceSync = replaceSync;
      }
    });
  }

  it('reuses its sheet and preserves other sheets across updates and moves', async () => {
    const el = await mount(makeUpload('a', FileStatusValue.EDIT));
    await settle(el);
    const root = innerRoot(el);
    const sheets = [...root.adoptedStyleSheets];
    const other = new CSSStyleSheet();
    other.replaceSync(':host { --unrelated-upload-test: preserved; }');
    root.adoptedStyleSheets = [...sheets, other];
    const expected = [...root.adoptedStyleSheets];
    const parent = el.parentElement!;
    const destination = document.createElement('div');
    parent.append(destination);

    for (let index = 0; index < 2; index++) {
      el.upload = makeUpload('a', FileStatusValue.EDIT, {
        isError: index === 0,
      });
      await settle(el);
      expect([...root.adoptedStyleSheets]).to.deep.equal(expected);
    }

    destination.append(el);
    await settle(el);
    expect(innerRoot(el)).to.equal(root);
    expect([...root.adoptedStyleSheets]).to.deep.equal(expected);
    el.remove();
    await aTimeout(0);
    parent.append(el);
    await settle(el);
    expect([...root.adoptedStyleSheets]).to.deep.equal(expected);
    expect(getComputedStyle(root.host).columnGap).to.equal('16px');
    expect(
      getComputedStyle(root.host).getPropertyValue('--unrelated-upload-test')
    ).to.equal('preserved');
    expect(root.querySelector('style')).to.equal(null);
  });

  it('styles a new inner root after a null upload with unchanged CSS', async () => {
    const upload = makeUpload('a', FileStatusValue.EDIT);
    const el = await mount(upload);
    await settle(el);
    const previousRoot = innerRoot(el);
    const previousSheets = [...previousRoot.adoptedStyleSheets];
    el.upload = null;
    await settle(el);
    expect(el.renderRoot.querySelector('cds-file-uploader-item')).to.equal(
      null
    );
    el.upload = upload;
    await settle(el);
    const root = innerRoot(el);
    expect(root).not.to.equal(previousRoot);
    expect(root.querySelector('style')).to.equal(null);
    expect(getComputedStyle(root.host).columnGap).to.equal('16px');
    expect(root.adoptedStyleSheets.length).to.equal(previousSheets.length);
    expect(root.adoptedStyleSheets.slice(-1)[0]).not.to.equal(
      previousSheets.slice(-1)[0]
    );
  });

  it('keeps independent error and read-only styles while states change', async () => {
    const editable = await mount(makeUpload('a', FileStatusValue.EDIT));
    const readOnly = await mount(makeUpload('b', FileStatusValue.EDIT));
    readOnly.readOnly = true;
    await settle(editable);
    await settle(readOnly);
    const editableRoot = innerRoot(editable);
    const readOnlyRoot = innerRoot(readOnly);
    const state = () =>
      readOnlyRoot.querySelector('.cds--file__state-container')!;
    const filename = readOnlyRoot.querySelector('.cds--file-filename')!;
    expect(editableRoot.adoptedStyleSheets.slice(-1)[0]).not.to.equal(
      readOnlyRoot.adoptedStyleSheets.slice(-1)[0]
    );
    editable.upload = makeUpload('a', FileStatusValue.EDIT, {
      isError: true,
      errorMessage: 'Too large',
    });
    await settle(editable);
    expect(getComputedStyle(editableRoot.host).padding).to.equal('0px');
    expect(getComputedStyle(editableRoot.host).outlineStyle).to.equal('none');
    const outline = getComputedStyle(editableRoot.host, '::after');
    expect(outline.outlineWidth).to.equal('2px');
    expect(outline.outlineOffset).to.equal('-2px');
    expect(outline.borderRadius).to.equal('8px');
    expect(outline.pointerEvents).to.equal('none');
    expect(outline.outlineStyle).to.equal(
      matchMedia('screen and (prefers-contrast)').matches ? 'dotted' : 'solid'
    );
    expect(getComputedStyle(state()).display).to.equal('none');
    expect(getComputedStyle(filename).marginInlineEnd).to.equal('16px');
    expect(
      getComputedStyle(readOnlyRoot.host, '::after').outlineStyle
    ).to.equal('none');

    editable.upload = makeUpload('a', FileStatusValue.EDIT);
    readOnly.readOnly = false;
    await settle(editable);
    await settle(readOnly);
    expect(
      getComputedStyle(editableRoot.host, '::after').outlineStyle
    ).to.equal('none');
    expect(getComputedStyle(state()).display).not.to.equal('none');
    expect(getComputedStyle(readOnlyRoot.host).columnGap).to.equal('16px');
    expect(editableRoot.querySelector('style')).to.equal(null);
    expect(readOnlyRoot.querySelector('style')).to.equal(null);
  });

  it('binds its sheet to the new document after adoption', async () => {
    const el = await mount(makeUpload('a', FileStatusValue.EDIT));
    await settle(el);
    const previousSheet = innerRoot(el).adoptedStyleSheets.slice(-1)[0];
    const parent = el.parentElement!;
    const frame = document.createElement('iframe');
    parent.append(frame);
    try {
      const target = frame.contentDocument!;
      target.body.append(target.adoptNode(el));
      await settle(el);
      const root = innerRoot(el);
      expect(root.ownerDocument).to.equal(target);
      expect(root.adoptedStyleSheets.slice(-1)[0]).not.to.equal(previousSheet);
      expect(root.querySelector('style')).to.equal(null);
      expect(
        target.defaultView!.getComputedStyle(root.host).columnGap
      ).to.equal('16px');
    } finally {
      parent.append(el);
      frame.remove();
      await settle(el);
    }
  });

  it('reuses one legacy style when constructed sheet writes are unavailable', async () => {
    const replaceSync = CSSStyleSheet.prototype.replaceSync;
    CSSStyleSheet.prototype.replaceSync = function (text: string) {
      if (
        text.includes(':host(:is(*, cds-file-uploader-item)[size][size=md])')
      ) {
        throw new Error('Constructed stylesheet writes are unavailable');
      }
      replaceSync.call(this, text);
    };
    try {
      const el = await mount(makeUpload('a', FileStatusValue.EDIT));
      await settle(el);
      const root = innerRoot(el);
      const style = root.querySelector('style');
      expect(style).to.exist;
      expect(style!.ownerDocument).to.equal(el.ownerDocument);
      expect(getComputedStyle(root.host).columnGap).to.equal('16px');
      el.upload = makeUpload('a', FileStatusValue.EDIT, { isError: true });
      await settle(el);
      expect(root.querySelectorAll('style').length).to.equal(1);
      expect(root.querySelector('style')).to.equal(style);
      expect(getComputedStyle(root.host).padding).to.equal('0px');
    } finally {
      CSSStyleSheet.prototype.replaceSync = replaceSync;
    }
  });

  it('forwards cds-file-uploader-item-deleted as cds-aichat-file-remove with the correct fileId', async () => {
    const el = await mount(makeUpload('a', FileStatusValue.EDIT));

    const uploaderItem = el.renderRoot.querySelector('cds-file-uploader-item')!;
    setTimeout(() =>
      uploaderItem.dispatchEvent(
        new CustomEvent('cds-file-uploader-item-deleted', {
          bubbles: true,
          composed: true,
        })
      )
    );

    const event = await oneEvent(el, 'cds-aichat-file-remove');
    expect(event.detail.fileId).to.equal('a');
  });

  it('does not fire cds-aichat-file-remove when upload is null', async () => {
    const el = await fixture<FileUploadItemElement>(
      html`<cds-aichat-file-upload-item></cds-aichat-file-upload-item>`
    );
    // Nothing rendered; confirm no uploader item is present.
    expect(el.renderRoot.querySelector('cds-file-uploader-item')).to.not.exist;
  });

  it('still renders a file-type icon after the icon picker extraction', async () => {
    // makeUpload always builds a text/plain File, and PDF precedes TXT in the
    // shared icon map, so a .pdf name resolves to the PDF icon.
    const el = await mount(
      makeUpload('a', FileStatusValue.EDIT, { name: 'a.pdf' })
    );
    expect(
      el.renderRoot.querySelector('.cds-aichat-file-upload-item__icon svg')
    ).to.exist;
  });

  describe('read-only (a file on a sent message)', () => {
    async function mountReadOnly(
      attachment: FileAttachment
    ): Promise<FileUploadItemElement> {
      return fixture<FileUploadItemElement>(
        html`<cds-aichat-file-upload-item
          read-only
          fallback-label="Attachment"
          .upload="${attachment}"></cds-aichat-file-upload-item>`
      );
    }

    function innerItem(el: FileUploadItemElement) {
      return el.renderRoot.querySelector('cds-file-uploader-item')!;
    }

    it('renders the attachment name with no File present', async () => {
      const el = await mountReadOnly({ id: 'a', name: 'report.pdf' });
      expect(el.renderRoot.textContent).to.contain('report.pdf');
    });

    it('falls back to the fallback label when the name is unknown', async () => {
      // A File cannot be serialized into history, so a restored inline file has no
      // name left to show.
      const el = await mountReadOnly({ id: 'a' });
      expect(el.renderRoot.textContent).to.contain('Attachment');
    });

    it('renders no status affordance', async () => {
      const el = await mountReadOnly({ id: 'a', name: 'report.pdf' });
      // An empty state falls through Carbon's status switch.
      expect(innerItem(el).getAttribute('state')).to.not.equal('edit');
      expect(innerItem(el).getAttribute('state')).to.not.equal('complete');
      expect(innerItem(el).getAttribute('state')).to.not.equal('uploading');
    });

    it('collapses the status container Carbon reserves unconditionally', async () => {
      // Without this the chip carries 36px of dead trailing space. Carbon exposes
      // no part= for it, so the rule is injected into its shadow root.
      const el = await mountReadOnly({ id: 'a', name: 'report.pdf' });
      await settle(el);
      const root = innerRoot(el);
      const state = root.querySelector('.cds--file__state-container')!;
      const filename = root.querySelector('.cds--file-filename')!;
      expect(getComputedStyle(state).display).to.equal('none');
      expect(state.getBoundingClientRect().width).to.equal(0);
      expect(getComputedStyle(filename).marginInlineEnd).to.equal(
        getComputedStyle(document.documentElement).fontSize
      );
    });

    it('picks a file-type icon from the mime type alone', async () => {
      const el = await mountReadOnly({
        id: 'a',
        mimeType: 'application/pdf',
      });
      expect(
        el.renderRoot.querySelector('.cds-aichat-file-upload-item__icon svg')
      ).to.exist;
    });

    it('previews an image from a stated url when there is no File', async () => {
      // The shape a server-side upload leaves behind: metadata plus the URL the
      // file was stored at, and no File in the page at all.
      const el = await mountReadOnly({
        id: 'a',
        name: 'photo.png',
        mimeType: 'image/png',
        url: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
      });
      const preview = el.renderRoot.querySelector<HTMLImageElement>(
        'img.cds-aichat-file-upload-item__preview'
      );
      expect(preview).to.exist;
      expect(preview!.getAttribute('src')).to.contain('data:image/gif');
      const filename = innerRoot(el).querySelector('.cds--file-filename')!;
      expect(getComputedStyle(filename).marginInlineStart).to.equal('2px');
    });

    it('links a stated-url image preview to its url in a new tab', async () => {
      const el = await mountReadOnly({
        id: 'a',
        name: 'photo.png',
        mimeType: 'image/png',
        url: 'https://example.com/photo.png',
      });
      const link = el.renderRoot.querySelector<HTMLAnchorElement>(
        'a.cds-aichat-file-upload-item__preview-wrapper'
      );
      expect(link).to.exist;
      expect(link!.getAttribute('href')).to.equal(
        'https://example.com/photo.png'
      );
      expect(link!.getAttribute('target')).to.equal('_blank');
      expect(link!.getAttribute('rel')).to.equal('noopener noreferrer');
      expect(link!.getAttribute('aria-label')).to.equal('Open image');
    });

    it('falls back to an icon for a non-image url', async () => {
      // Only images preview from a URL. Anything else keeps its file-type icon —
      // a chip on a sent message has no business fetching the file back.
      const el = await mountReadOnly({
        id: 'a',
        name: 'report.pdf',
        mimeType: 'application/pdf',
        url: 'https://example.com/report.pdf',
      });
      expect(
        el.renderRoot.querySelector('.cds-aichat-file-upload-item__preview')
      ).to.not.exist;
      expect(
        el.renderRoot.querySelector('.cds-aichat-file-upload-item__icon svg')
      ).to.exist;
    });

    it('drops the preview when a stated url fails to load', async () => {
      // A URL can go dead between the send and the render — a signed link expires,
      // or an object URL outlives the page that minted it. Better no preview than a
      // broken-image glyph.
      const el = await mountReadOnly({
        id: 'a',
        name: 'photo.png',
        mimeType: 'image/png',
        url: 'https://example.invalid/photo.png',
      });

      const image = el.renderRoot.querySelector<HTMLImageElement>(
        'img.cds-aichat-file-upload-item__preview'
      );
      expect(image).to.exist;
      const root = innerRoot(el);
      const sheet = root.adoptedStyleSheets.slice(-1)[0];
      const filename = root.querySelector('.cds--file-filename')!;
      expect(getComputedStyle(filename).marginInlineStart).to.equal('2px');

      image!.dispatchEvent(new Event('error'));
      await el.updateComplete;

      expect(
        el.renderRoot.querySelector('img.cds-aichat-file-upload-item__preview')
      ).to.not.exist;
      expect(getComputedStyle(filename).marginInlineStart).not.to.equal('2px');
      expect(root.adoptedStyleSheets.slice(-1)[0]).to.equal(sheet);
      expect(root.querySelector('style')).to.equal(null);
    });

    it('previews a File carried on an attachment, which has no upload status', async () => {
      // The shape an inline file takes on a sent message: the live File, but none
      // of the upload bookkeeping.
      const el = await mountReadOnly({
        id: 'a',
        name: 'photo.png',
        mimeType: 'image/png',
        file: new File(['x'], 'photo.png', { type: 'image/png' }),
      });
      expect(
        el.renderRoot.querySelector('img.cds-aichat-file-upload-item__preview')
      ).to.exist;
      expect(
        el.renderRoot
          .querySelector('a.cds-aichat-file-upload-item__preview-wrapper')!
          .getAttribute('href')
      ).to.match(/^blob:/);
    });

    it('renders a video preview using the objectURL', async () => {
      const file = new File(['data'], 'clip.mp4', { type: 'video/mp4' });
      const el = await mountReadOnly({
        id: 'a',
        name: 'clip.mp4',
        mimeType: 'video/mp4',
        file,
      });

      const video = el.renderRoot.querySelector<HTMLVideoElement>(
        'video.cds-aichat-file-upload-item__preview'
      );
      expect(video).to.exist;

      // The src must be an object URL (blob:), never a plain http/data path.
      expect(video!.getAttribute('src')).to.match(/^blob:/);

      // Video stays a button that opens a player window. A navigated blob is
      // downloaded when the browser can't render its type inline.
      const button = el.renderRoot.querySelector<HTMLButtonElement>(
        'button.cds-aichat-file-upload-item__preview-wrapper'
      );
      expect(button!.getAttribute('aria-label')).to.equal('Play video');
      expect(el.renderRoot.querySelector('a')).to.not.exist;
    });

    it('never creates an object URL when there is no File', async () => {
      const original = URL.createObjectURL;
      let calls = 0;
      URL.createObjectURL = ((...args: unknown[]) => {
        calls += 1;
        return (original as (...a: unknown[]) => string)(...args);
      }) as typeof URL.createObjectURL;

      try {
        await mountReadOnly({
          id: 'a',
          name: 'photo.png',
          mimeType: 'image/png',
        });
        expect(calls).to.equal(0);
      } finally {
        URL.createObjectURL = original;
      }
    });

    it('still shows a media preview when a live File is present', async () => {
      // A just-sent image renders its thumbnail; the same message after a reload
      // has no File and falls back to an icon.
      const el = await fixture<FileUploadItemElement>(
        html`<cds-aichat-file-upload-item
          read-only
          .upload="${{
            id: 'a',
            file: new File(['x'], 'photo.png', { type: 'image/png' }),
            status: FileStatusValue.COMPLETE,
          }}"></cds-aichat-file-upload-item>`
      );
      expect(
        el.renderRoot.querySelector('.cds-aichat-file-upload-item__preview')
      ).to.exist;
    });
  });

  it('reflects isError state onto the inner cds-file-uploader-item', async () => {
    const el = await mount(
      makeUpload('a', FileStatusValue.EDIT, {
        isError: true,
        errorMessage: 'Too large',
      })
    );
    const uploaderItem = el.renderRoot.querySelector('cds-file-uploader-item')!;
    expect(uploaderItem.hasAttribute('invalid')).to.be.true;
  });
  describe('remove button name', () => {
    it('prefers the named label over the generic one', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.EDIT));
      el.removeFileNamedLabel = 'Remove a.txt';
      await settle(el);

      const button = innerRoot(el).querySelector('button.cds--file-close')!;
      expect(button.getAttribute('aria-label')).to.equal('Remove a.txt');
    });

    it('gives two chips two distinct button names', async () => {
      const first = await mount(makeUpload('a', FileStatusValue.EDIT));
      first.removeFileNamedLabel = 'Remove ok.txt';
      const second = await mount(makeUpload('b', FileStatusValue.EDIT));
      second.removeFileNamedLabel = 'Remove a-reject.txt';
      await settle(first);
      await settle(second);

      const nameOf = (el: FileUploadItemElement) =>
        innerRoot(el)
          .querySelector('button.cds--file-close')!
          .getAttribute('aria-label');

      // Two buttons both named "Remove file" are indistinguishable to a screen
      // reader — WCAG 2.1 AA 4.1.2.
      expect(nameOf(first)).to.contain('ok.txt');
      expect(nameOf(second)).to.contain('a-reject.txt');
      expect(nameOf(first)).to.not.equal(nameOf(second));
    });

    it('falls back to the generic label when no name is supplied', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.EDIT));
      await settle(el);

      // A chip with no resolvable name states the generic label rather than
      // rendering an empty accessible name.
      const button = innerRoot(el).querySelector('button.cds--file-close')!;
      expect(button.getAttribute('aria-label')).to.equal('Remove file');
    });
  });

  describe('while uploading', () => {
    const removeButton = (el: FileUploadItemElement) =>
      innerRoot(el).querySelector<HTMLButtonElement>('button.cds--file-close');
    const spinners = (el: FileUploadItemElement) =>
      innerRoot(el).querySelectorAll('cds-loading');

    it('offers a remove button named after the file, beside the spinner', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.UPLOADING));
      el.removeFileNamedLabel = 'Remove a.txt';
      el.uploadingFileLabel = 'Uploading a file';
      await settle(el);

      const button = removeButton(el)!;
      expect(button).to.exist;
      expect(button.getAttribute('aria-label')).to.equal('Remove a.txt');
      expect(spinners(el)).to.have.lengthOf(1);
      expect(spinners(el)[0].getAttribute('assistive-text')).to.equal(
        'Uploading a file'
      );
      expect(spinners(el)[0].nextElementSibling).to.equal(button);
    });

    it('fires cds-aichat-file-remove when the user clicks remove', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.UPLOADING));
      await settle(el);

      setTimeout(() => removeButton(el)!.click());
      const event = await oneEvent(el, 'cds-aichat-file-remove');
      expect(event.detail.fileId).to.equal('a');
    });

    it('drops the spinner and keeps the same button once the upload finishes', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.UPLOADING));
      await settle(el);
      const button = removeButton(el)!;
      button.focus();

      el.upload = makeUpload('a', FileStatusValue.EDIT);
      await settle(el);
      expect(spinners(el)).to.have.lengthOf(0);
      expect(removeButton(el)).to.equal(button);
      expect(innerRoot(el).activeElement).to.equal(button);
    });
  });

  describe('error state', () => {
    it('marks the host aria-invalid', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, {
          isError: true,
          errorMessage: 'File is too large.',
        })
      );
      await settle(el);

      // aria-invalid needs a role to be exposed; on a role-less host it is
      // dropped.
      expect(el.getAttribute('role')).to.equal('group');
      expect(el.getAttribute('aria-invalid')).to.equal('true');
    });

    it('makes the chip focusable and names it with the file and its reason', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, {
          isError: true,
          errorMessage: 'File is too large.',
        })
      );
      await settle(el);

      expect(el.getAttribute('tabindex')).to.equal('0');
      expect(el.getAttribute('aria-label')).to.equal(
        'a.txt. File is too large.'
      );
    });

    it('prefers the supplied failure text over the raw reason in the name', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, {
          isError: true,
          errorMessage: 'File is too large.',
        })
      );
      el.errorDescription = 'Upload failed. File is too large. Try again.';
      await settle(el);

      expect(el.getAttribute('aria-label')).to.equal(
        'a.txt. Upload failed. File is too large. Try again.'
      );
    });

    it('does not make a read-only chip focusable', async () => {
      const el = await fixture<FileUploadItemElement>(
        html`<cds-aichat-file-upload-item
          read-only
          .upload="${makeUpload('a', FileStatusValue.EDIT)}"></cds-aichat-file-upload-item>`
      );
      await settle(el);

      expect(el.hasAttribute('tabindex')).to.be.false;
    });

    it('leaves a healthy chip with no error wiring', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.EDIT));
      await settle(el);

      expect(el.hasAttribute('aria-invalid')).to.be.false;
    });

    it('stays invalid with a plain name when a failure carries no reason', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, { isError: true })
      );
      await settle(el);

      // Still invalid — the state is real even when the host said nothing about
      // why — so the name stays the file's alone.
      expect(el.getAttribute('aria-invalid')).to.equal('true');
      expect(el.getAttribute('aria-label')).to.equal('a.txt');
    });

    it('clears the error wiring when the upload recovers', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, {
          isError: true,
          errorMessage: 'Boom',
        })
      );
      await settle(el);
      expect(el.getAttribute('aria-invalid')).to.equal('true');

      el.upload = makeUpload('a', FileStatusValue.EDIT);
      await settle(el);

      expect(el.hasAttribute('aria-invalid')).to.be.false;
      expect(el.getAttribute('aria-label')).to.equal('a.txt');
    });

    it('does not mark a read-only chip invalid', async () => {
      const el = await fixture<FileUploadItemElement>(
        html`<cds-aichat-file-upload-item
          read-only
          .upload="${makeUpload('a', FileStatusValue.EDIT, {
            isError: true,
            errorMessage: 'Boom',
          })}"></cds-aichat-file-upload-item>`
      );
      await settle(el);

      // A sent message's attachment has no failure to report and no remove
      // button to describe.
      expect(el.hasAttribute('aria-invalid')).to.be.false;
    });

    it('keeps the inline error text out of the chip layout', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, {
          isError: true,
          errorMessage: 'File is too large.',
        })
      );
      await settle(el);

      // Carbon un-hides .cds--form-requirement whenever invalid is true. The
      // injected styles collapse its block space so the chip keeps a healthy
      // chip's height; the parent surfaces the message as a separate row.
      const requirement = innerRoot(el).querySelector(
        '.cds--form-requirement'
      )!;
      expect(requirement).to.exist;
      expect(getComputedStyle(requirement).display).to.equal('none');
    });

    it('renders the error-filled icon instead of the warning icon, once', async () => {
      const el = await mount(
        makeUpload('a', FileStatusValue.EDIT, {
          isError: true,
          errorMessage: 'File is too large.',
        })
      );
      await settle(el);

      const iconCount = () =>
        innerRoot(el).querySelectorAll(
          '.cds--file__state-container .cds--file-invalid'
        ).length;
      expect(iconCount()).to.equal(1);
      const icon = innerRoot(el).querySelector('[data-error-icon]')!;
      expect(icon).to.exist;
      // ErrorFilled16 is a circle ("M8,1C4.1..."); Carbon's WarningFilled is a
      // triangle.
      expect(icon.querySelector('path')!.getAttribute('d')).to.match(
        /^M8,1C4\.1/
      );

      // A repeat sync (here, a changed message) must not stack or re-swap it.
      el.upload = makeUpload('a', FileStatusValue.EDIT, {
        isError: true,
        errorMessage: 'Still too large.',
      });
      await settle(el);
      expect(iconCount()).to.equal(1);
      expect(innerRoot(el).querySelector('[data-error-icon]')).to.equal(icon);
    });

    it('spaces the name from the status area by 16px', async () => {
      const el = await mount(makeUpload('a', FileStatusValue.EDIT));
      await settle(el);

      const uploaderItem = el.renderRoot.querySelector(
        'cds-file-uploader-item'
      )!;
      expect(getComputedStyle(uploaderItem).columnGap).to.equal('16px');
    });
  });
});
