/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import Card from '@carbon/ai-chat-components/es/react/card.js';
import React, { useState } from 'react';

import { useServiceManager } from '../../../../hooks/useServiceManager';

import { HasClassName } from '../../../../../types/utilities/HasClassName';

import {
  CitationCardContent,
  CitationCardProps,
  CitationType,
} from './CitationCardContent';

import { CitationClickableCard } from './CitationClickableCard';

import { viewActions } from '../../../../state';

/**
 * Shows a Citation Card that will add an onClick handler to open up content that doesn't fit in the card IF NEEDED.
 */

interface ExpandToPanelCardProps
  extends HasClassName, Omit<CitationCardProps, 'type'> {
  /** The local ID of the item the citation belongs to. */
  sourceItemID?: string;
  /** The ID of that item's message. */
  sourceMessageID?: string;
  /** The citation's index in that item's `citations`. */
  citationIndex?: number;
}

function ExpandToPanelCard({
  className,
  citation,
  onSelectCitation,
  relatedSearchResult,
  sourceItemID,
  sourceMessageID,
  citationIndex,
}: ExpandToPanelCardProps) {
  const serviceManager = useServiceManager();
  const { title } = citation;

  // If there's a searchResult that isn't empty than the card is expandable. Otherwise The CitationCardContent component
  // will measure itself with the citation text as its content and will let this component know if it can fit the
  // contents in the tile. If it can't fit the contents then it needs to be a clickable tile that can expand into a
  // panel.
  const [isExpandable, setIsExpandable] = useState(
    Boolean(relatedSearchResult?.body)
  );

  function onViewSourcePanelButtonClick() {
    // If a search result is provided we want to show that in the panel with the citation text highlighted, otherwise
    // just show the citation.
    serviceManager.store.dispatch(
      viewActions.setViewSourcePanelIsOpen(
        true,
        citation,
        relatedSearchResult,
        sourceItemID !== undefined &&
          sourceMessageID !== undefined &&
          citationIndex >= 0
          ? { itemID: sourceItemID, messageID: sourceMessageID, citationIndex }
          : undefined
      )
    );
  }

  function renderTile(className?: string) {
    return (
      <Card className={className}>
        <div slot="body">
          <CitationCardContent
            citation={citation}
            type={CitationType.EXPAND_IF_NEEDED}
            setIsExpandable={setIsExpandable}
            isExpandable={isExpandable}
          />
        </div>
      </Card>
    );
  }

  if (!citation) {
    return null;
  }

  if (isExpandable) {
    return (
      <CitationClickableCard
        className={className}
        title={title}
        onClick={onViewSourcePanelButtonClick}
        onSelectCitation={onSelectCitation}>
        {renderTile()}
      </CitationClickableCard>
    );
  }

  return renderTile(className);
}

export { ExpandToPanelCard };
