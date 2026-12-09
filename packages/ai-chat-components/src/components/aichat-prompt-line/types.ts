/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Public types for the input subsystem. Curated suggestion / item /
 * list-renderer types live in `tiptap/types.ts` and are re-exported here
 * so consumers see them at the package's public surface.
 */

import type { JSONContent } from '@tiptap/core';

export type {
  BaseSuggestionConfig,
  TriggerSuggestionConfig,
  AutocompleteConfig,
  StartersConfig,
  SuggestionItem,
  CustomListProps,
  TriggerChangeEventDetail,
} from './tiptap/types.js';

export { FileStatusValue } from './file-upload-types.js';
export type { FileUpload } from './file-upload-types.js';

/**
 * Detail payload for the input change event, emitted when the editor content
 * changes. Post-PR-3, `content` is Tiptap-native `JSONContent` (the
 * segment-array transport is gone).
 */
export interface InputChangeEventDetail {
  /** Plain-text projection (mention/command nodes contribute their `attrs.value || attrs.label`). */
  rawValue: string;
  /** Editor doc as Tiptap JSONContent. */
  content?: JSONContent;
}

/**
 * Detail payload for the send event, emitted when the user submits a message.
 */
export interface SendEventDetail {
  /** The plain-text content of the submitted message. */
  text: string;
}

/**
 * Detail payload for the file select event, emitted when files are chosen for upload.
 */
export interface FileSelectEventDetail {
  /** The list of files selected by the user. */
  files: File[];
}

/**
 * Detail payload for the file remove event, emitted when a file is removed from the upload list.
 */
export interface FileRemoveEventDetail {
  /** The unique ID of the file that was removed. */
  fileId: string;
}

/**
 * Detail payload for the typing event, emitted when the user starts or stops typing.
 */
export interface TypingEventDetail {
  /** Whether the user is currently typing. */
  isTyping: boolean;
}

/** Describes how focus entered the prompt editor. */
export interface PromptFocusEventDetail {
  /** Whether keyboard interaction caused focus. */
  keyboard: boolean;
}

/** Exposes the editor keyboard event. */
export interface PromptKeydownEventDetail {
  /** Original keydown event received by the editor. */
  originalEvent: KeyboardEvent;
}

/** Details emitted by the prompt editor runtimes. */
export interface PromptLineEventDetailMap {
  /** Current editor content. */
  'cds-aichat-prompt-change': InputChangeEventDetail;
  /** How focus entered the editor. */
  'cds-aichat-prompt-focus': PromptFocusEventDetail;
  /** The editor lost focus without a detail payload. */
  'cds-aichat-prompt-blur': null;
  /** Whether the user is typing. */
  'cds-aichat-prompt-typing': TypingEventDetail;
  /** Original keyboard event. */
  'cds-aichat-prompt-keydown': PromptKeydownEventDetail;
  /** A send request without a detail payload. */
  'cds-aichat-prompt-send-intent': null;
}
