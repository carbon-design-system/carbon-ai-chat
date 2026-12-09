/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cx from 'classnames';
import React from 'react';
import { CitationCardContent, CitationType } from './CitationCardContent';
import { ExpandToPanelCard } from './ExpandToPanelCard';
import {
  ConversationalSearchItemCitation,
  SearchResult,
} from '../../../../../types/messaging/Messages';
import { isValidURL } from '../../../../utils/htmlUtils';
import { Card, CardBody } from '../../../../components/carbon/Card';

/**
 * This component takes a ConversationalSearchItemCitation OR a SearchResult and decides which kind of Card to display
 * it in.
 */

function CitationCard({
  citation,
  isSelected,
  onSelectCitation,
  relatedSearchResult,
}: {
  citation: ConversationalSearchItemCitation;
  isSelected?: boolean;
  onSelectCitation?: () => void;
  relatedSearchResult?: SearchResult;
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
      'cds-aichat--citation-card--url': type === CitationType.URL,
      'cds-aichat--citation-card--no-url': type !== CitationType.URL,
    },
    'cds-aichat--widget__text-ellipsis'
  );

  if (type === CitationType.URL) {
    return (
      <Card
        className={className}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onSelectCitation}
        onFocus={onSelectCitation}>
        <CardBody>
          <CitationCardContent citation={citation} type={type} />
        </CardBody>
      </Card>
    );
  }

  return (
    <ExpandToPanelCard
      citation={citation}
      className={className}
      onSelectCitation={onSelectCitation}
      relatedSearchResult={relatedSearchResult}
    />
  );
}

const CitationCardExport = React.memo(CitationCard);

export { CitationCardExport as CitationCard };
