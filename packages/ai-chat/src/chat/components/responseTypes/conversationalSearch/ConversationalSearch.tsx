/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createComponent } from '@lit/react';
import { CDSSkeletonPlaceholder as SkeletonPlaceholderElement } from '@carbon/web-components/es/components/skeleton-placeholder/index.js';
import ConversationalSearchShell from '@carbon/ai-chat-components/es/react/conversational-search-shell.js';
import {
  insertHighlightMarkdown,
  sortCitations,
} from '@carbon/ai-chat-components/es/components/aichat-conversational-search/citation-utils.js';
import { ScrollElementIntoViewFunction } from '../../../components-legacy/MessagesComponent';
import { useSelector } from '../../../hooks/useSelector';
import { shallowEqual } from '../../../../sdk/store/appStore';
import { deriveStreamingItemText } from '../../../../sdk/utils/streamingUtils';
import { AppState } from '../../../../types/state/AppState';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem';
import { ConversationalSearchItem } from '../../../../types/messaging/Messages';
import InlineError from '@carbon/ai-chat-components/es/react/inline-error.js';
import { MarkdownWithDefaults } from '../../helpers/MarkdownWithDefaults/MarkdownWithDefaults';
import { CitationsErrorBoundary } from './CitationsErrorBoundary';

const Citations = lazy(() => import('./ConversationalSearchCitations'));
const SkeletonPlaceholder = createComponent({
  tagName: SkeletonPlaceholderElement.is,
  elementClass: SkeletonPlaceholderElement,
  react: React,
});

interface ConversationalSearchProps {
  localMessageItem: LocalMessageItem<ConversationalSearchItem>;
  scrollElementIntoView: ScrollElementIntoViewFunction;
  isStreamingError: boolean;
}

function ConversationalSearch({
  localMessageItem,
  scrollElementIntoView,
  isStreamingError,
}: ConversationalSearchProps) {
  const [selectedCitationIndex, setSelectedCitationIndex] = useState(0);
  const [citationsOpen, setCitationsOpen] = useState(false);
  const citationsContainerRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const citationsOpenRef = useRef(false);
  const languagePack = useSelector(
    (state: AppState) => ({
      errors_generalContent: state.languagePack.errors_generalContent,
      errors_iconLabel: state.languagePack.errors_iconLabel,
      conversationalSearch_citationsLabel:
        state.languagePack.conversationalSearch_citationsLabel,
      conversationalSearch_toggleCitations:
        state.languagePack.conversationalSearch_toggleCitations,
      conversationalSearch_streamingIncomplete:
        state.languagePack.conversationalSearch_streamingIncomplete,
    }),
    shallowEqual
  );
  const messageItem = localMessageItem.item;
  const sortedCitations = useMemo(
    () => sortCitations(messageItem.citations),
    [messageItem.citations]
  );
  const streamingState = localMessageItem.ui_state.streamingState;
  const streaming = Boolean(streamingState && !streamingState.isDone);
  const text = deriveStreamingItemText(messageItem.text, streamingState);
  const highlightedText = insertHighlightMarkdown(
    text,
    citationsOpen ? sortedCitations?.[selectedCitationIndex] : null
  );

  const cancelScroll = useCallback(() => {
    clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = undefined;
  }, []);

  const scrollCitations = useCallback(() => {
    cancelScroll();
    // Include the shell's 16px gap, the toggle above, and suggestions below.
    scrollTimerRef.current = setTimeout(() => {
      const target = citationsContainerRef.current;
      if (citationsOpenRef.current && target) {
        scrollElementIntoView(target, 48, 64);
      }
      scrollTimerRef.current = undefined;
    }, 50);
  }, [cancelScroll, scrollElementIntoView]);

  useEffect(() => {
    citationsOpenRef.current = citationsOpen;
    if (!citationsOpen) {
      cancelScroll();
    }
  }, [citationsOpen, cancelScroll]);
  useEffect(() => cancelScroll, [cancelScroll]);

  function onSelectCitation(index: number) {
    setCitationsOpen(true);
    setSelectedCitationIndex(index);
    scrollCitations();
  }

  function onToggleCitations(event: CustomEvent<{ open: boolean }>) {
    setCitationsOpen(event.detail.open);
    if (event.detail.open) {
      scrollCitations();
    } else {
      cancelScroll();
    }
  }

  return (
    <ConversationalSearchShell
      className="cds-aichat--conversational-search"
      citationsOpen={citationsOpen}
      showCitationsToggle={Boolean(sortedCitations?.length)}
      citationsLabel={languagePack.conversationalSearch_citationsLabel}
      toggleLabel={languagePack.conversationalSearch_toggleCitations}
      onCitationsToggle={onToggleCitations}>
      <MarkdownWithDefaults
        text={highlightedText}
        streaming={streaming}
        highlight
      />
      {isStreamingError && (
        <div slot="answer-error">
          <InlineError iconLabel={languagePack.errors_iconLabel}>
            <MarkdownWithDefaults
              removeHTML
              text={languagePack.conversationalSearch_streamingIncomplete}
            />
          </InlineError>
        </div>
      )}
      <div slot="citations" ref={citationsContainerRef}>
        {citationsOpen && (
          <CitationsErrorBoundary
            errorText={languagePack.errors_generalContent}
            iconLabel={languagePack.errors_iconLabel}>
            <Suspense
              fallback={
                <SkeletonPlaceholder className="cds-aichat--conversational-search__skeleton" />
              }>
              <Citations
                citations={sortedCitations}
                sourceItemID={localMessageItem.ui_state.id}
                sourceMessageID={localMessageItem.fullMessageID}
                sourceCitations={messageItem.citations}
                searchResults={messageItem.search_results}
                selectedCitationIndex={selectedCitationIndex}
                onSelectCitation={onSelectCitation}
                onChange={setSelectedCitationIndex}
                onReady={scrollCitations}
              />
            </Suspense>
          </CitationsErrorBoundary>
        )}
      </div>
    </ConversationalSearchShell>
  );
}

export { ConversationalSearch };
