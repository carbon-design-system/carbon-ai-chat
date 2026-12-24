/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  ConversationalSearchItemCitation,
  SearchResult,
} from '../../messaging/Messages';

/**
 * The state of the conversational search citation panel.
 */
interface ViewSourcePanelState {
  /**
   * Indicates if the conversational search citation panel is open.
   */
  isOpen: boolean;

  /**
   * A citation either from ConversationalSearch or from legacy (non-conversational) search.
   */
  citationItem: ConversationalSearchItemCitation;

  /**
   * If the citation is for a {@link ConversationalSearchItem} then the ExpandToPanelCard should show a search result in
   * the panel because it has extra text and detail that could be valuable to the user.
   */
  relatedSearchResult?: SearchResult;

  /**
   * The local ID of the conversational search item the citation came from, so
   * the panel can follow that item when a later write replaces it.
   */
  sourceItemID?: string;

  /**
   * The ID of the message the citation came from, so the panel closes when
   * that message is removed.
   */
  sourceMessageID?: string;

  /** The citation's index in its item's `citations`. */
  citationIndex?: number;
}

export type { ViewSourcePanelState };
