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
import { repeat } from 'lit/directives/repeat.js';

import { AriaAnnouncerManager } from '../../../globals/utils/aria-announcer-manager.js';
import { carbonElement } from '../../../globals/decorators/carbon-element.js';
import prefix from '../../../globals/settings.js';
import type {
  FileUpload,
  FileRemoveEventDetail,
} from '../../prompt-line/src/types.js';

import './file-upload-item.js';
import styles from './file-uploads.scss?lit';

/** Minimal per-file state captured between renders to diff status transitions. */
interface UploadSnapshot {
  status: FileUpload['status'];
  isError: boolean;
  errorMessage?: string;
}

/**
 * Displays a list of file uploads with status indicators, and announces upload
 * state changes (added / uploading / success / failure / removed) to screen
 * readers via the shared {@link AriaAnnouncerManager}.
 *
 * The element stays mounted whenever uploading is available (even with no
 * pending files) so its live regions survive removal of the last file; the host
 * reflects a `has-uploads` attribute so the surrounding layout can collapse its
 * spacing when empty.
 *
 * @element cds-aichat-file-uploads
 * @fires {CustomEvent<FileRemoveEventDetail>} cds-aichat-file-remove - Fired when a file is removed
 */
@carbonElement(`${prefix}-file-uploads`)
class FileUploadsElement extends LitElement {
  static styles = css`
    ${unsafeCSS(styles)}
  `;

  /** Array of file uploads to display. */
  @property({ type: Array, attribute: false })
  uploads: FileUpload[] = [];

  /**
   * Returns the sorted order of uploads for display. When errors are present,
   * errored uploads appear first (alphabetical by name), followed by healthy
   * uploads (alphabetical by name). When no errors are present, all uploads
   * are sorted alphabetically by name.
   */
  private get _sortedUploads(): FileUpload[] {
    const errored = this.uploads.filter((u) => u.isError);
    const healthy = this.uploads.filter((u) => !u.isError);

    const byName = (a: FileUpload, b: FileUpload) =>
      (a.file?.name ?? '').localeCompare(b.file?.name ?? '', undefined, {
        sensitivity: 'base',
      });

    if (errored.length > 0) {
      return [...errored.sort(byName), ...healthy.sort(byName)];
    }
    return [...this.uploads].sort(byName);
  }

  /** Label for the remove file button, used when no file name is available. */
  @property({ type: String, attribute: 'remove-file-label' })
  removeFileLabel = 'Remove file';

  /**
   * Returns the accessible name for one file's remove button. Receives the file
   * name so the consumer can interpolate it, giving each button a distinct name.
   * The default English formatter is for standalone use; `@carbon/ai-chat`
   * supplies an `intl`-backed one. A file with no name falls back to
   * {@link removeFileLabel}.
   */
  @property({ type: Object, attribute: false })
  getRemoveFileLabel: (args: { name?: string }) => string = ({ name }) =>
    name ? `Remove ${name}` : this.removeFileLabel;

  /** Label announced and shown while a file is uploading. */
  @property({ type: String, attribute: 'uploading-file-label' })
  uploadingFileLabel = 'Uploading file';

  /** Announced when a file is removed from the upload list. */
  @property({ type: String, attribute: 'file-removed-label' })
  fileRemovedLabel = 'File removed.';

  /** Announced when a file finishes uploading successfully. */
  @property({ type: String, attribute: 'upload-success-label' })
  uploadSuccessLabel = 'The file was uploaded successfully.';

  /** Announced when a file fails to upload, ahead of the host's own reason. */
  @property({ type: String, attribute: 'upload-failure-label' })
  uploadFailureLabel = 'There was an error uploading the file.';

  /**
   * Returns the announcement made when one or more files are added in the same
   * frame. Receives the batch count so the consumer can localize and pluralize
   * (correct plural rules are locale-specific). The default English formatter is
   * for standalone use; `@carbon/ai-chat` supplies an `intl`-backed one. Files
   * added together are announced once, not once per file.
   */
  @property({ type: Object, attribute: false })
  getFilesAddedText: (args: { count: number }) => string = ({ count }) =>
    count === 1 ? 'File added.' : `${count} files added.`;

  /**
   * Returns the announcement made when one or more files begin uploading in the
   * same frame. Receives the batch count for localization/pluralization; the
   * default English formatter is for standalone use.
   */
  @property({ type: Object, attribute: false })
  getFilesUploadingText: (args: { count: number }) => string = ({ count }) =>
    count === 1 ? 'Uploading file.' : `Uploading ${count} files.`;

  /**
   * Returns the announcement made when uploads fail, receiving one reason per
   * failed file so every reason is carried without repeating a shared title. The
   * default builds on {@link uploadFailureLabel} and is for standalone use;
   * `@carbon/ai-chat` supplies one composed from its language pack. Failures
   * with no stated reason announce the label alone.
   */
  @property({ type: Object, attribute: false })
  getFileUploadFailureText: (args: { messages: string[] }) => string = ({
    messages,
  }) => [this.uploadFailureLabel, ...messages].filter(Boolean).join(' ');

  /** Whether scrolling is required to view the entire width of all file upload items. */
  @state()
  private _hasOverflow = false;

  private _announcer = new AriaAnnouncerManager();

  /** Previous-frame snapshot keyed by upload id, used to detect transitions. */
  private _snapshots = new Map<string, UploadSnapshot>();

  /**
   * The element holding focus before a re-render. Reordering chips moves their
   * DOM nodes, and moving a focused node drops focus, so it is put back once
   * the move is done.
   */
  private _focusedBeforeUpdate: HTMLElement | null = null;

  /** Where the focused chip sat in the list before a re-render. */
  private _focusedChipIndex = -1;

  private _resizeObserver = new ResizeObserver(() => {
    this._checkOverflow();
  });

  private _checkOverflow() {
    const container = this.renderRoot.querySelector<HTMLElement>(
      `.${prefix}--file-uploads-container`
    );
    this._hasOverflow =
      !!container && container.scrollWidth > container.clientWidth;
  }

  protected firstUpdated() {
    const politeRegions = this.renderRoot.querySelectorAll<HTMLDivElement>(
      `.${prefix}--file-uploads-live-region[aria-live="polite"]`
    );
    const assertiveRegions = this.renderRoot.querySelectorAll<HTMLDivElement>(
      `.${prefix}--file-uploads-live-region[aria-live="assertive"]`
    );

    this._announcer.connect([...politeRegions], [...assertiveRegions]);
    // Seed from the initial uploads so the already-rendered set does not
    // produce a burst of "added" announcements on first paint. Failures are left
    // unseeded so the first diff still reports them: the element remounts when the
    // input is hidden and re-shown, and a blocking failure must not be swallowed.
    this._snapshots = this._snapshotOf(
      this.uploads.filter((upload) => !upload.isError)
    );
  }

  /**
   * Returns the element that holds focus inside this list. Focus can sit on a
   * chip or on the Remove button nested in Carbon's shadow root, so the depth
   * varies; walk down rather than assume it.
   */
  private _deepActiveElement(): HTMLElement | null {
    let active = this.shadowRoot?.activeElement ?? null;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return active as HTMLElement | null;
  }

  private _chips(): HTMLElement[] {
    return [
      ...this.renderRoot.querySelectorAll<HTMLElement>(
        'cds-aichat-file-upload-item'
      ),
    ];
  }

  /**
   * Moves focus to the remove button of the chip now at `index`, else of the
   * last chip. Does nothing when the list is empty.
   */
  private _focusChipAt(index: number) {
    const chips = this._chips();
    const chip = chips[index] ?? chips[chips.length - 1];
    const removeButton = chip?.shadowRoot
      ?.querySelector('cds-file-uploader-item')
      ?.shadowRoot?.querySelector<HTMLElement>('.cds--file-close');
    (removeButton ?? chip)?.focus();
  }

  protected willUpdate(changedProperties: PropertyValues) {
    this._focusedBeforeUpdate = changedProperties.has('uploads')
      ? this._deepActiveElement()
      : null;
    this._focusedChipIndex = this._focusedBeforeUpdate
      ? this._chips().indexOf(this.shadowRoot?.activeElement as HTMLElement)
      : -1;
  }

  disconnectedCallback() {
    this._resizeObserver.disconnect();
    this._announcer.disconnect();
    super.disconnectedCallback();
  }

  protected updated(changedProperties: PropertyValues) {
    const focused = this._focusedBeforeUpdate;
    this._focusedBeforeUpdate = null;
    if (focused?.isConnected && this._deepActiveElement() !== focused) {
      focused.focus();
    } else if (focused && !focused.isConnected) {
      this._focusChipAt(this._focusedChipIndex);
    }

    if (changedProperties.has('uploads')) {
      this.toggleAttribute('has-uploads', this.uploads.length > 0);
      this._announceTransitions();

      this._resizeObserver.disconnect();
      const container = this.renderRoot.querySelector<HTMLElement>(
        `.${prefix}--file-uploads-container`
      );
      if (container) {
        this._resizeObserver.observe(container);
        this._checkOverflow();
      } else {
        this._hasOverflow = false;
      }
    }
  }

  private _snapshotOf(uploads: FileUpload[]): Map<string, UploadSnapshot> {
    return new Map(
      uploads.map((upload) => [
        upload.id,
        {
          status: upload.status,
          isError: Boolean(upload.isError),
          errorMessage: upload.errorMessage,
        },
      ])
    );
  }

  /**
   * Announce per-file status transitions by diffing the current uploads against
   * the previous frame. The input list never carries a positive "complete"
   * status (a finished assistant upload settles back to "edit"), so success is
   * inferred from the `uploading → not-uploading` transition. Removals are
   * announced from {@link _handleFileRemove} instead — diffing would also fire
   * when uploads clear on send.
   *
   * Added and uploading transitions are coalesced: when several files are added
   * or start uploading in the same frame, a single counted announcement is made
   * (via {@link getFilesAddedText} / {@link getFilesUploadingText}) rather than
   * one per file. Success settles per file in its own frame, so it is announced
   * inline.
   *
   * Failures are diffed as a whole set rather than per edge: uploads resolve one
   * at a time, so a per-edge diff repeats the title and recovery sentence for
   * each failing file, and says nothing when removing one of two failed files
   * leaves the other's reason on screen.
   */
  private _announceTransitions() {
    const previous = this._snapshots;

    let addedCount = 0;
    let uploadingCount = 0;

    for (const upload of this.uploads) {
      const before = previous.get(upload.id);
      const isError = Boolean(upload.isError);

      if (!before) {
        // New item this frame.
        if (upload.status === 'uploading') {
          uploadingCount += 1;
        } else if (!isError) {
          addedCount += 1;
        }
      } else if (
        before.status === 'uploading' &&
        upload.status !== 'uploading' &&
        !isError
      ) {
        this._announcer.announce(this.uploadSuccessLabel);
      } else if (
        before.status !== 'uploading' &&
        upload.status === 'uploading'
      ) {
        // A staged file that begins uploading. Files staged in the input area
        // start in the "edit" state and flip to "uploading" once their upload
        // begins, so this transition fires for staged-then-uploaded files (the
        // "added" announcement already fired when they were staged).
        uploadingCount += 1;
      }
    }

    // Keyed by id as well as reason so a failure with no reason still announces.
    const failed = this.uploads.filter((upload) => upload.isError);
    const signature = failed
      .map((upload) => `${upload.id}:${upload.errorMessage ?? ''}`)
      .join('\n');
    const previousSignature = [...previous.entries()]
      .filter(([, snapshot]) => snapshot.isError)
      .map(([id, snapshot]) => `${id}:${snapshot.errorMessage ?? ''}`)
      .join('\n');

    if (failed.length > 0 && signature !== previousSignature) {
      this._announcer.announce(
        this.getFileUploadFailureText({
          messages: failed
            .map((upload) => upload.errorMessage ?? '')
            .filter(Boolean),
        }),
        'assertive'
      );
    }
    if (addedCount > 0) {
      this._announcer.announce(this.getFilesAddedText({ count: addedCount }));
    }
    if (uploadingCount > 0) {
      this._announcer.announce(
        this.getFilesUploadingText({ count: uploadingCount })
      );
    }

    this._snapshots = this._snapshotOf(this.uploads);
  }

  private _handleFileRemove(_e: CustomEvent<FileRemoveEventDetail>) {
    // Announce here rather than in the diff so we only speak on a user-initiated
    // removal, not when uploads clear on send.
    this._announcer.announce(this.fileRemovedLabel);
    // Event was dispatched composed+bubbling from file-upload-item — it will
    // continue to bubble to the consumer. No need to re-dispatch.
  }

  render() {
    const sorted = this._sortedUploads;

    return html`
      <div class="${prefix}--file-uploads-live-region" aria-live="polite"></div>
      <div class="${prefix}--file-uploads-live-region" aria-live="polite"></div>
      <div
        class="${prefix}--file-uploads-live-region"
        aria-live="assertive"></div>
      <div
        class="${prefix}--file-uploads-live-region"
        aria-live="assertive"></div>
      ${
        this.uploads && this.uploads.length > 0
          ? html`
              <div
                class="${prefix}--file-uploads-gradient-wrapper${this._hasOverflow ? ` ${prefix}--file-uploads-gradient-wrapper--overflow` : ''}">
                <div class="${prefix}--file-uploads-container">
                  ${repeat(
                    sorted,
                    (upload) => upload.id,
                    (upload) => html`
                      <cds-aichat-file-upload-item
                        .upload="${upload}"
                        remove-file-label="${this.removeFileLabel}"
                        remove-file-named-label="${this.getRemoveFileLabel({
                          name: upload.file?.name,
                        })}"
                        uploading-file-label="${this.uploadingFileLabel}"
                        error-description="${
                          upload.isError
                            ? this.getFileUploadFailureText({
                                messages: upload.errorMessage
                                  ? [upload.errorMessage]
                                  : [],
                              })
                            : ''
                        }"
                        @cds-aichat-file-remove="${this._handleFileRemove}"></cds-aichat-file-upload-item>
                    `
                  )}
                </div>
              </div>
            `
          : nothing
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-file-uploads': FileUploadsElement;
  }
}

export default FileUploadsElement;
