/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { JSONContent } from '@tiptap/core';
import type { PromptLineElement } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';
// The pure helpers module: the prompt-line entry registers its elements.
import { textToDoc } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/tiptap/json-utils.js';
import type { PendingUpload } from '@carbon/ai-chat-components/es/components/aichat-file-uploads/types.js';
import { hasSendableInput } from './sendableInput';
import { literalTextToDoc } from '../../../sdk/utils/inputContent';

interface InputValueChange {
  rawValue: string;
  content?: JSONContent;
}

/**
 * Applies a change event from the input. The local display document stays null
 * for a text-only change, so a send carries no display content. The tracked
 * draft gets the document for the text, so `input.content` matches `rawValue`.
 */
function changeInputValue(
  { rawValue, content }: InputValueChange,
  changeLocalValue: (rawValue: string, content: JSONContent | null) => void,
  changeTrackedValue?: (value: InputValueChange) => void
) {
  changeLocalValue(rawValue, content ?? null);
  changeTrackedValue?.({
    rawValue,
    content: content ?? textToDoc(rawValue),
  });
}

interface SendInputValueArgs {
  getRawValue: () => string;
  getDisplayContent: () => JSONContent | null;
  pendingUploads?: readonly PendingUpload[];
  effectiveDisableSend: boolean;
  onSendInput: (text: string, displayContent?: JSONContent) => void;
  clearLocalValue: () => void;
  getPromptLine: () => Pick<
    PromptLineElement,
    'clearContent' | 'resetHistory'
  > | null;
  /** Gets the empty document when no surface was cleared to send it. */
  clearTrackedValue?: (content?: JSONContent) => void;
}

function sendInputValue({
  getRawValue,
  getDisplayContent,
  pendingUploads,
  effectiveDisableSend,
  onSendInput,
  clearLocalValue,
  getPromptLine,
  clearTrackedValue,
}: SendInputValueArgs) {
  const text = getRawValue().trim();
  if (!hasSendableInput(text, pendingUploads) || effectiveDisableSend) {
    return;
  }

  // The callback may replace the surface or active slice before clearing.
  onSendInput(text, getDisplayContent() ?? undefined);
  clearLocalValue();
  const promptLine = getPromptLine();
  if (promptLine) {
    // The surface's clear sends the empty document with its change event.
    promptLine.clearContent();
    promptLine.resetHistory();
    clearTrackedValue?.();
  } else {
    clearTrackedValue?.(textToDoc(''));
  }
}

interface MirrorInputValueArgs {
  rawValue: string;
  sliceChanged: boolean;
  restoreDraft: boolean;
  getRawValue: () => string;
  changeLocalValue: (rawValue: string) => void;
  getPromptLine: () => Pick<
    PromptLineElement,
    'getValue' | 'setContent'
  > | null;
}

function mirrorInputValue({
  rawValue,
  sliceChanged,
  restoreDraft,
  getRawValue,
  changeLocalValue,
  getPromptLine,
}: MirrorInputValueArgs) {
  if (rawValue === getRawValue()) {
    return;
  }

  changeLocalValue(rawValue);
  // Draft restoration applies the new slice's full document after readiness.
  if (restoreDraft && sliceChanged) {
    return;
  }
  const promptLine = getPromptLine();
  if (promptLine && promptLine.getValue() !== rawValue) {
    promptLine.setContent(literalTextToDoc(rawValue));
  }
}

export { changeInputValue, mirrorInputValue, sendInputValue };
