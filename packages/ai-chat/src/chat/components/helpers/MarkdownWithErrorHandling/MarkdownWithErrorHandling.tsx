/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';

import { useSharedSelector } from '../../../hooks/useSharedSelector.js';
import { shallowEqual } from '../../../../sdk/store/appStore.js';
import { AppState } from '../../../../types/state/AppState.js';
import { LocalMessageItemStreamingState } from '../../../../types/messaging/LocalMessageItem.js';
import InlineError from '@carbon/ai-chat-components/es/react/inline-error.js';
import { MarkdownWithDefaults } from '../MarkdownWithDefaults/MarkdownWithDefaults.js';
import { deriveStreamingItemText } from '../../../../sdk/utils/streamingUtils.js';
import { TextItem } from '../../../../types/messaging/Messages.js';

interface MarkdownWithErrorHandlingProps {
  /**
   * The full text of the item to render. This is used once the streaming is done.
   */
  text: string;

  /**
   * The current state of streaming of the text.
   */
  streamingState: LocalMessageItemStreamingState<TextItem>;

  /**
   * Indicates if HTML should be removed from the text before it is converted to markdown.
   */
  removeHTML: boolean;

  /**
   * Indicates if this should display an error message.
   */
  isStreamingError?: boolean;
}

/** The strings every text item reads, shared by every row. */
const selectMarkdownErrorStrings = (state: AppState) => ({
  conversationalSearch_streamingIncomplete:
    state.languagePack.conversationalSearch_streamingIncomplete,
  errors_iconLabel: state.languagePack.errors_iconLabel,
});

/**
 * This item renders some text that may contain rich content. This component also supports the display of text as it
 * is streaming in chunks (currently only TextItem chunks are supported).
 */
function MarkdownWithErrorHandling(props: MarkdownWithErrorHandlingProps) {
  const { text, streamingState, removeHTML, isStreamingError } = props;

  const languagePack = useSharedSelector(
    selectMarkdownErrorStrings,
    shallowEqual
  );

  // Chunk-delivered items accumulate their text in `streamingState.chunks`;
  // upsert-delivered items carry the whole text on the item with empty chunks.
  const textToUse = deriveStreamingItemText(text, streamingState);

  return (
    <>
      <MarkdownWithDefaults
        text={textToUse}
        removeHTML={removeHTML}
        streaming={streamingState && !streamingState.isDone}
        highlight={true}
      />
      {isStreamingError && (
        <InlineError iconLabel={languagePack.errors_iconLabel}>
          <MarkdownWithDefaults
            removeHTML
            text={languagePack.conversationalSearch_streamingIncomplete}
          />
        </InlineError>
      )}
    </>
  );
}

export { MarkdownWithErrorHandling };
