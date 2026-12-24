/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import Card from '@carbon/ai-chat-components/es/react/card.js';
import cx from 'classnames';
import React from 'react';
import { CitationCardContent, CitationType } from './CitationCardContent';
import { ExpandToPanelCard } from './ExpandToPanelCard';
import {
  ConversationalSearchItemCitation,
  SearchResult,
} from '../../../../../types/messaging/Messages';
import { isValidURL } from '../../../../utils/htmlUtils';

/**
 * This component takes a ConversationalSearchItemCitation OR a SearchResult and decides which kind of Card to display
 * it in.
 */

function CitationCard({
  citation,
  isSelected,
  onSelectCitation,
  relatedSearchResult,
  sourceItemID,
  sourceMessageID,
  citationIndex,
}: {
  citation: ConversationalSearchItemCitation;
  isSelected?: boolean;
  onSelectCitation?: () => void;
  relatedSearchResult?: SearchResult;
  /** The local ID of the item the citation belongs to. */
  sourceItemID?: string;
  /** The ID of that item's message. */
  sourceMessageID?: string;
  /** The citation's index in that item's `citations`. */
  citationIndex?: number;
}) {
  const { url } = citation;

  function getType(): CitationType {
    if (url && isValidURL(url)) {
      return CitationType.URL;
    }
    return CitationType.EXPAND_IF_NEEDED;
  }

  const type = getType();
  const className = cx(
    'cds-aichat--citation-card',
    {
      'cds-aichat--citation-card--selected': isSelected,
      'cds-aichat--citation-card--clickable': type === CitationType.URL,
      'cds-aichat--citation-card--url': type === CitationType.URL,
      'cds-aichat--citation-card--no-url': type !== CitationType.URL,
    },
    'cds-aichat--widget__text-ellipsis'
  );

  if (type === CitationType.URL) {
    return (
      <a
        className={className}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onSelectCitation}
        onFocus={onSelectCitation}>
        <Card>
          <div slot="body">
            <CitationCardContent citation={citation} type={type} />
          </div>
        </Card>
      </a>
    );
  }

  return (
    <ExpandToPanelCard
      citation={citation}
      className={className}
      onSelectCitation={onSelectCitation}
      relatedSearchResult={relatedSearchResult}
      sourceItemID={sourceItemID}
      sourceMessageID={sourceMessageID}
      citationIndex={citationIndex}
    />
  );
}

const CitationCardExport = React.memo(CitationCard);

export { CitationCardExport as CitationCard };
