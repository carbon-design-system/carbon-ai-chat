/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  css,
  html,
  LitElement,
  nothing,
  type PropertyValues,
  unsafeCSS,
} from 'lit';
import { property, state } from 'lit/decorators.js';

import { isBrowser } from '../../globals/utils/browser-utils.js';
import { prefix } from '../../globals/settings.js';
import {
  attachRootStyles,
  type RootStyles,
} from '../../globals/utils/root-styles.js';

import '@carbon/web-components/es/components/file-uploader/index.js';

import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import { carbonIconToSVG } from '@carbon/web-components/es/globals/internal/icon-loader-utils.js';
import PlayFilledAlt16 from '@carbon/icons/es/play--filled--alt/16.js';
import ErrorFilled16 from '@carbon/icons/es/error--filled/16.js';
import { pickFileTypeIcon } from './file-type-icon.js';

import type { FileRemoveEventDetail } from '../aichat-prompt-line/types.js';
import type { FileAttachment, PendingUpload } from './types.js';

import styles from './aichat-file-upload-item.scss?lit';

interface SyncAttributeOptions {
  /** The element to set the attribute on. */
  element: Element;

  /** The qualified attribute name. */
  attribute: string;

  /** The value to set, or nothing to remove the attribute. */
  value?: string;
}

/** Sets `attribute` to `value`, or removes it when there is no value. */
function syncAttribute({ element, attribute, value }: SyncAttributeOptions) {
  if (value) {
    element.setAttribute(attribute, value);
  } else {
    element.removeAttribute(attribute);
  }
}

/**
 * The name, type, and (when available) `File` behind the chip, resolved from
 * whichever input was supplied.
 */
interface ResolvedFile {
  name?: string;
  mimeType?: string;
  file?: File;
  url?: string;
}

/**
 * Renders a single file chip with an optional media preview or file-type icon.
 *
 * Serves both places a file appears. In the input area it is driven by `upload`,
 * which carries the live `File`, and shows upload status plus a remove button. In a
 * sent message it is driven by either input with `read-only` set: no status, no
 * remove affordance. `attachment` exists for the read-only case where there is no
 * `File` at all — a message restored from conversation history — since a `File`
 * cannot be serialized.
 *
 * @element cds-aichat-file-upload-item
 * @fires {CustomEvent<FileRemoveEventDetail>} cds-aichat-file-remove - Requests removal of this file.
 */
class FileUploadItemElement extends LitElement {
  static get is() {
    return `${prefix}-aichat-file-upload-item`;
  }

  static styles = css`
    ${unsafeCSS(styles)}
  `;

  /**
   * The file to render. A {@link PendingUpload} when the live `File` is to hand, as in
   * the input area; a {@link FileAttachment} when only metadata survives, as on a
   * message restored from conversation history.
   */
  @property({ type: Object, attribute: false })
  upload: PendingUpload | FileAttachment | null = null;

  /**
   * Renders the chip without status or a remove button, for a file on a message
   * that has already been sent.
   */
  @property({ type: Boolean, attribute: 'read-only', reflect: true })
  readOnly = false;

  /** Label for the remove file button, used when no file name is available. */
  @property({ type: String, attribute: 'remove-file-label' })
  removeFileLabel = 'Remove file';

  /**
   * Accessible name for the remove button, with the file name already
   * interpolated by the caller. Falls back to {@link removeFileLabel}.
   */
  @property({ type: String, attribute: 'remove-file-named-label' })
  removeFileNamedLabel?: string;

  /** Label for the uploading status. */
  @property({ type: String, attribute: 'uploading-file-label' })
  uploadingFileLabel = 'Uploading';

  /**
   * Full failure text for a failed upload, announced after the file name when the
   * chip takes focus. Falls back to the upload's own error message.
   */
  @property({ type: String, attribute: 'error-description' })
  errorDescription?: string;

  /** Text shown when the file's name is not known. */
  @property({ type: String, attribute: 'fallback-label' })
  fallbackLabel = 'Attachment';

  /**
   * A preview URL that failed to load, so the chip can fall back to a file-type
   * icon. Holds the URL rather than a flag, so a new one is tried afresh: a stated
   * URL can go dead between the send and the render — a signed link expires, or an
   * object URL outlives the page that minted it.
   */
  @state()
  private _failedPreviewURL: string | null = null;

  /** Object URL created for image/video previews. Revoked on disconnect or when the file changes. */
  private _objectURL: string | null = null;

  /** The File instance the current object URL was created for. */
  private _objectURLFile: File | null = null;

  /**
   * The chip's content, resolved from whichever shape `upload` holds. Stated name
   * and type win where they exist; a `File` supplies them otherwise. Both shapes may
   * carry a `File`, so this branches on the `File` rather than on the shape.
   */
  private get _resolved(): ResolvedFile | null {
    const value = this.upload;
    if (!value) {
      return null;
    }

    const attachment = value as FileAttachment;
    const file =
      (value as PendingUpload).file instanceof File
        ? (value as PendingUpload).file
        : undefined;

    if (file) {
      return {
        name: attachment.name ?? file.name,
        mimeType: attachment.mimeType ?? file.type,
        file,
      };
    }

    return {
      name: attachment.name,
      mimeType: attachment.mimeType,
      url: attachment.url,
    };
  }

  /**
   * Whether `upload` is a staged upload rather than a sent attachment. Keyed on
   * `status`, which only an upload has — an attachment may carry a `File` too, so
   * the `File` no longer tells the two apart.
   */
  private _isUpload(
    value: PendingUpload | FileAttachment
  ): value is PendingUpload {
    return typeof (value as PendingUpload).status === 'string';
  }

  /** Upload status, which only a staged file has. */
  private get _uploadStatus(): string {
    return this.upload && this._isUpload(this.upload) ? this.upload.status : '';
  }

  /** Error state, which only a staged file has. */
  private get _uploadError(): { isError: boolean; message: string } {
    if (!this.upload || !this._isUpload(this.upload)) {
      return { isError: false, message: '' };
    }
    const isError = this.upload.status === 'error';
    // Carbon shows the text whenever it's set, so a retry's leftover message stays out.
    return {
      isError,
      message: isError ? this.upload.errorMessage || '' : '',
    };
  }

  private _getOrCreateObjectURL(file: File): string | null {
    if (this._objectURLFile !== file) {
      if (this._objectURL) {
        URL.revokeObjectURL(this._objectURL);
      }
      this._objectURL = URL.createObjectURL(file);
      this._objectURLFile = file;
    }
    return this._objectURL;
  }

  private _hasMediaPreview(): boolean {
    const resolved = this._resolved;
    if (!resolved) {
      return false;
    }

    const type = resolved.mimeType ?? '';
    if (resolved.file) {
      return type.startsWith('image/') || type.startsWith('video/');
    }

    // With no `File` to build an object URL from, only a stated URL can stand in,
    // and only for an image that loads. Everything else falls back to a file-type
    // icon.
    return this._canPreviewURL(resolved.url) && type.startsWith('image/');
  }

  /** Whether a stated URL is usable as a preview source. */
  private _canPreviewURL(url: string | undefined): url is string {
    return Boolean(url) && url !== this._failedPreviewURL;
  }

  updated(changedProperties: PropertyValues) {
    this._syncInjectedStyles();

    if (
      changedProperties.has('readOnly') ||
      changedProperties.has('upload') ||
      changedProperties.has('errorDescription') ||
      changedProperties.has('uploadingFileLabel') ||
      !this._syncedErrorState
    ) {
      this._syncErrorState();
    }
  }

  private _syncedErrorState = false;

  /**
   * Carbon hides the invalid icon and leaves its failure message unreferenced, so
   * the chip states the failure itself, in its name, for a screen reader to read
   * when the chip takes focus.
   */
  private async _syncErrorState(): Promise<void> {
    const { isError, message } = this._uploadError;
    const invalid = !this.readOnly && isError;

    // `aria-invalid` on a role-less host is dropped, so an input-area chip states
    // a role and names itself. A read-only chip is already a list item in the
    // message list.
    const name = this.readOnly ? undefined : this._resolved?.name;
    // The failure text is folded into the name because an id reference from the
    // host cannot reach into this shadow root, and a group's contents are not read
    // when it takes focus. Focusing the chip then announces the whole failure.
    const failure = this.errorDescription || message;
    const hasFailureToAnnounce = Boolean(invalid && failure && name);
    const label = hasFailureToAnnounce ? `${name}. ${failure}` : name;
    syncAttribute({
      element: this,
      attribute: 'role',
      value: this.readOnly ? undefined : 'group',
    });
    syncAttribute({ element: this, attribute: 'aria-label', value: label });
    // Focusable so keyboard and screen reader users can land on the chip itself,
    // and hear its state.
    syncAttribute({
      element: this,
      attribute: 'tabindex',
      value: this.readOnly ? undefined : '0',
    });
    syncAttribute({
      element: this,
      attribute: 'aria-invalid',
      value: invalid ? 'true' : undefined,
    });

    const inner = this.shadowRoot?.querySelector(
      'cds-file-uploader-item'
    ) as LitElement | null;
    if (!inner) {
      return;
    }

    // Carbon draws the invalid icon in its own update, after ours. Wait for that
    // render before looking for the icon.
    await inner.updateComplete;

    const innerRoot = inner.shadowRoot;
    if (!innerRoot) {
      return;
    }
    this._syncedErrorState = true;

    // Carbon hardcodes its WarningFilled icon for the invalid state. Swap in
    // ErrorFilled; the marker keeps repeat syncs from replacing it again.
    const warningIcon = innerRoot.querySelector(
      `.${prefix}--file__state-container .${prefix}--file-invalid:not([data-error-icon])`
    );
    if (invalid && warningIcon) {
      const template = document.createElement('template');
      template.innerHTML = carbonIconToSVG(ErrorFilled16, {
        class: `${prefix}--file-invalid`,
        'aria-hidden': 'true',
        'data-error-icon': '',
      });
      warningIcon.replaceWith(template.content);
    }

    this._syncUploadingIndicator(innerRoot);
  }

  /**
   * Carbon's uploading state shows a spinner and no remove button, so an
   * uploading chip renders Carbon's editing state and adds the spinner ahead of
   * its remove button. The marker finds the spinner again to update or remove
   * it.
   */
  private _syncUploadingIndicator(innerRoot: ShadowRoot) {
    const uploading = !this.readOnly && this._uploadStatus === 'uploading';
    const button = innerRoot.querySelector(
      '.cds--file__state-container .cds--file-close'
    );
    let spinner = innerRoot.querySelector('[data-uploading-indicator]');
    if (!uploading || !button) {
      spinner?.remove();
      return;
    }

    if (!spinner) {
      spinner = innerRoot.ownerDocument.createElement('cds-loading');
      spinner.setAttribute('type', 'small');
      spinner.setAttribute('data-uploading-indicator', '');
    }
    spinner.setAttribute('assistive-text', this.uploadingFileLabel);
    if (spinner.nextElementSibling !== button) {
      button.before(spinner);
    }
  }

  /**
   * Overrides Carbon's `cds-file-uploader-item` styles from inside its shadow
   * root, since it exposes no `part=` for the affected elements.
   *
   * Keep the existing selector specificity for both constructed sheets and the
   * legacy `<style>` fallback.
   */
  private _syncInjectedStyles() {
    const innerRoot = this.shadowRoot?.querySelector(
      'cds-file-uploader-item'
    )?.shadowRoot;
    if (!innerRoot) {
      this._injectedStyles = undefined;
      return;
    }

    const rules: string[] = [];
    if (this._hasMediaPreview()) {
      rules.push(
        `:host(:is(*, cds-file-uploader-item)) p.${prefix}--file-filename { margin-inline-start: 2px; }`
      );
    }
    if (this.readOnly) {
      rules.push(`:host .${prefix}--file__state-container { display: none; }`);
      // Carbon hangs the chip's trailing padding off the status container, so
      // hiding it leaves the name flush to the edge against a 1rem leading margin.
      // Restate it on the name to even the two sides up.
      rules.push(`.${prefix}--file-filename { margin-inline-end: 1rem; }`);
    }
    if (!this.readOnly) {
      // Column gap between the name and the status area.
      rules.push(
        ':host(:is(*, cds-file-uploader-item)[size][size=md]) { gap: 0 var(--cds-spacing-05, 1rem); }'
      );
      // Column gap between the status area's children (error icon, remove button).
      rules.push(
        `:host([size]) .${prefix}--file__state-container { gap: var(--cds-spacing-02, 0.25rem); }`
      );
    }
    if (!this.readOnly && this._uploadError.isError) {
      // Override core component's invalid-state styles: remove its padding and outline, hide
      // inline error text, and redraw the outline so it paints above the content.
      rules.push(':host([invalid][size]) { padding: 0; outline: none; }');
      rules.push(
        `:host([invalid][size]) .${prefix}--form-requirement { display: none; }`
      );
      rules.push(
        ':host([invalid][size])::after { content: ""; position: absolute; inset: 0; border-radius: 0.5rem; outline: 2px solid var(--cds-support-error, #da1e28); outline-offset: -2px; pointer-events: none; }'
      );
      rules.push(
        '@media screen and (prefers-contrast) { :host([invalid][size])::after { outline-style: dotted; } }'
      );
    }

    this._applyInjectedStyles(innerRoot, rules.join('\n'));
  }

  private _applyInjectedStyles(innerRoot: ShadowRoot, nextText: string) {
    const ownerDocument = innerRoot.ownerDocument;
    const previous = this._injectedStyles;
    if (
      previous?.root === innerRoot &&
      previous.ownerDocument === ownerDocument
    ) {
      previous.styles.update(nextText);
      return;
    }
    // A sheet built for the old document can't stay adopted after the root
    // moves documents. A replaced root takes its old styles with it.
    if (previous?.root === innerRoot) {
      previous.styles.detach();
    }
    this._injectedStyles = {
      root: innerRoot,
      ownerDocument,
      styles: attachRootStyles(innerRoot, nextText),
    };
  }

  /** Local to the inner root, so detaching a chip needs no stylesheet mutation. */
  private _injectedStyles?: {
    root: ShadowRoot;
    ownerDocument: Document;
    styles: RootStyles;
  };

  connectedCallback() {
    super.connectedCallback();
    // Recheck the document after adoption, even if no public property changed.
    this.requestUpdate();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._objectURL) {
      URL.revokeObjectURL(this._objectURL);
      this._objectURL = null;
      this._objectURLFile = null;
    }
  }

  private _renderPreview() {
    const resolved = this._resolved;
    if (!resolved) {
      return nothing;
    }

    const { file, name, url } = resolved;
    const type = resolved.mimeType ?? '';

    // Image preview from the live File. An attachment without one falls through to
    // the URL branch below, and failing that to a file-type icon.
    if (file && type.startsWith('image/')) {
      const objectURL = this._getOrCreateObjectURL(file);
      if (!objectURL) {
        return nothing;
      }

      return html`<a
        class="${prefix}-aichat-file-upload-item__preview-wrapper"
        href="${objectURL}"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open image">
        <img
          class="${prefix}-aichat-file-upload-item__preview"
          src="${objectURL}"
          width="36"
          height="36"
          alt=""
          aria-hidden="true" />
      </a>`;
    }

    // Video preview
    if (file && type.startsWith('video/')) {
      const objectURL = this._getOrCreateObjectURL(file);
      if (!objectURL) {
        return nothing;
      }

      const openVideo = () => {
        const newWindow = isBrowser()
          ? window.open('', '_blank', 'width=800,height=600')
          : null;

        if (!newWindow) {
          return;
        }

        const style = newWindow.document.createElement('style');
        style.textContent =
          '* { margin: 0; padding: 0; background: #000 } video { display: block; width: 100%; height: 100vh; object-fit: contain }';
        const video = newWindow.document.createElement('video');
        video.src = objectURL;
        video.controls = true;
        video.autoplay = true;
        newWindow.document.title = name ?? '';
        newWindow.document.head.appendChild(style);
        newWindow.document.body.appendChild(video);
      };

      return html`<button
        class="${prefix}-aichat-file-upload-item__preview-wrapper"
        type="button"
        aria-label="Play video"
        @click="${openVideo}">
        <video
          class="${prefix}-aichat-file-upload-item__preview"
          src="${objectURL}"
          width="36"
          height="36"
          preload="metadata"
          muted
          playsinline
          tabindex="-1"
          aria-hidden="true"
          @loadedmetadata="${(e: Event) => {
            (e.target as HTMLVideoElement).currentTime = 0.1;
          }}"></video
        ><span
          class="${prefix}-aichat-file-upload-item__play-badge"
          aria-hidden="true"
          >${iconLoader(PlayFilledAlt16)}</span
        >
      </button>`;
    }

    // Image preview from a stated URL — an attachment whose file lives on a server
    // rather than in the page. No video equivalent: playback would stream the file
    // back, which a chip on a sent message has no business doing.
    if (this._canPreviewURL(url) && type.startsWith('image/')) {
      return html`<a
        class="${prefix}-aichat-file-upload-item__preview-wrapper"
        href="${url}"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open image">
        <img
          class="${prefix}-aichat-file-upload-item__preview"
          src="${url}"
          width="36"
          height="36"
          alt=""
          aria-hidden="true"
          @error="${() => {
            this._failedPreviewURL = url;
          }}" />
      </a>`;
    }

    // File type icon (for supported icons)
    const icon = pickFileTypeIcon(name, type);
    if (icon) {
      return html`<span
        class="${prefix}-aichat-file-upload-item__icon"
        aria-hidden="true"
        >${iconLoader(icon)}</span
      >`;
    }

    return nothing;
  }

  private _handleRemove() {
    if (!this.upload) {
      return;
    }

    this.dispatchEvent(
      new CustomEvent<FileRemoveEventDetail>('cds-aichat-file-remove', {
        detail: { fileId: this.upload.id },
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    const resolved = this._resolved;
    if (!resolved) {
      return nothing;
    }

    // Every staged file renders Carbon's editing state, so each keeps its remove
    // button: an uploading file so the user can stop the upload (with the spinner
    // `_syncUploadingIndicator` adds), a failed one so the user can clear it. A
    // read-only chip passes an empty state, which falls through Carbon's status
    // switch and renders no affordance; `_syncInjectedStyles` collapses the
    // container it still reserves.
    const state = this.readOnly || !this._uploadStatus ? '' : 'edit';
    const error = this._uploadError;

    return html`
      <cds-file-uploader-item
        size="md"
        .state="${state}"
        .iconDescription="${this.removeFileNamedLabel || this.removeFileLabel}"
        .errorSubject="${error.message}"
        ?invalid="${!this.readOnly && error.isError}"
        @cds-file-uploader-item-deleted="${this._handleRemove}">
        ${this._renderPreview()} ${resolved.name || this.fallbackLabel}
      </cds-file-uploader-item>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-file-upload-item': FileUploadItemElement;
  }
}

export default FileUploadItemElement;
