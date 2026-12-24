/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { IFrameItem } from '../../messaging/Messages';

/**
 * The state of the iframe panel.
 */
interface IFramePanelState {
  /**
   * Indicates if the iframe panel is open.
   */
  isOpen: boolean;

  /**
   * The iframe message item with the content to load.
   */
  messageItem: IFrameItem;

  /**
   * The local ID of the item the panel opened from, so the panel can follow
   * that item when a later write replaces it.
   */
  sourceItemID?: string;

  /**
   * The ID of the message the panel opened from, so the panel closes when
   * that message is removed.
   */
  sourceMessageID?: string;
}

export type { IFramePanelState };
