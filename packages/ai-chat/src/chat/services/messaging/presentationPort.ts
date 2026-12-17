/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { DeepPartial } from '../../../types/utilities/DeepPartial';
import type { ResponseUserProfile } from '../../../types/messaging/Messages';

interface StreamAnnouncementContent {
  hasReasoning: boolean;
  hasDisplayableContent: boolean;
  responseUserProfile?: DeepPartial<ResponseUserProfile>;
}

import type { LocalMessageItem } from '../../../types/messaging/LocalMessageItem';

interface MessagePresentationPort {
  openHomeScreen?(): void;
  openHistoryResponsePanel?(local: LocalMessageItem): void;
  getMessagesScrollBottom?(): number | undefined;
  restoreMessagesScroll?(scrollBottom: number | undefined): void;
  announceSendFailure?(): void;
  announceStreamStarts?(
    messageID: string,
    content: StreamAnnouncementContent
  ): void;
  getUserDefinedResponseSlot?(messageItemID: string): string | undefined;
  hasCustomPromptLine(): boolean;
  announceSending(): void;
  requestComposerFocus(): void;
  /** Requests focus as an automatic change does, skipped during a page-load open the host kept from taking focus. */
  requestAutomaticFocus?(): void;
  closeHomeScreenIfOpen(): void;
  closeResponsePanelIfOpen(): void;
  closeHomeScreen(): void;
}

export type { MessagePresentationPort, StreamAnnouncementContent };
