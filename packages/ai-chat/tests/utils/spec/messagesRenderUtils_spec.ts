/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { buildRenderableMessageMetadata } from '../../../src/chat/utils/messagesRenderUtils';
import type { DrawnMessageItem } from '../../../src/chat/hooks/useDrawnMessageItems';
import {
  Message,
  MessageRequest,
  MessageResponse,
  MessageResponseTypes,
} from '../../../src/types/messaging/Messages';
import { LocalMessageItem } from '../../../src/types/messaging/LocalMessageItem';
import type { ChatSDKMessageItem } from '../../../src/types/instance/ChatSDKState';

function createLocalMessageItem(
  fullMessageID: string,
  itemID: string
): LocalMessageItem {
  return {
    fullMessageID,
    item: { response_type: MessageResponseTypes.TEXT } as any,
    ui_state: { id: itemID },
  };
}

function toDrawnItems(
  localItems: LocalMessageItem[],
  allMessages: Record<string, Message>
): DrawnMessageItem[] {
  return localItems.map((localMessageItem) => ({
    localMessageItem,
    message: allMessages[localMessageItem.fullMessageID],
    messageItem: {} as Readonly<ChatSDKMessageItem>,
  }));
}

describe('buildRenderableMessageMetadata', () => {
  describe('previousIsUnnamedRequest', () => {
    it('marks the second of two consecutive unnamed requests as previousIsUnnamedRequest', () => {
      const request1 = {
        id: 'msg-1',
        input: { text: 'first' },
      } as unknown as MessageRequest;
      const request2 = {
        id: 'msg-2',
        input: { text: 'second' },
      } as unknown as MessageRequest;

      const localItems = [
        createLocalMessageItem('msg-1', 'item-1'),
        createLocalMessageItem('msg-2', 'item-2'),
      ];
      const allMessages = {
        'msg-1': request1,
        'msg-2': request2,
      };

      const metadata = buildRenderableMessageMetadata(
        toDrawnItems(localItems, allMessages),
        ''
      );

      expect(metadata[0].previousIsUnnamedRequest).toBe(false);
      expect(metadata[1].previousIsUnnamedRequest).toBe(true);
    });

    it('returns false when an unnamed request follows a named request', () => {
      const namedRequest = {
        id: 'msg-1',
        input: { text: 'first' },
        history: { user_profile: { nickname: 'Alice' } },
      } as unknown as MessageRequest;
      const unnamedRequest = {
        id: 'msg-2',
        input: { text: 'second' },
      } as unknown as MessageRequest;

      const localItems = [
        createLocalMessageItem('msg-1', 'item-1'),
        createLocalMessageItem('msg-2', 'item-2'),
      ];
      const allMessages = {
        'msg-1': namedRequest,
        'msg-2': unnamedRequest,
      };

      const metadata = buildRenderableMessageMetadata(
        toDrawnItems(localItems, allMessages),
        ''
      );

      expect(metadata[0].previousIsUnnamedRequest).toBe(false);
      expect(metadata[1].previousIsUnnamedRequest).toBe(false);
    });

    it('returns false when a named request follows an unnamed request', () => {
      const unnamedRequest = {
        id: 'msg-1',
        input: { text: 'first' },
      } as unknown as MessageRequest;
      const namedRequest = {
        id: 'msg-2',
        input: { text: 'second' },
        history: { user_profile: { nickname: 'Alice' } },
      } as unknown as MessageRequest;

      const localItems = [
        createLocalMessageItem('msg-1', 'item-1'),
        createLocalMessageItem('msg-2', 'item-2'),
      ];
      const allMessages = {
        'msg-1': unnamedRequest,
        'msg-2': namedRequest,
      };

      const metadata = buildRenderableMessageMetadata(
        toDrawnItems(localItems, allMessages),
        ''
      );

      expect(metadata[0].previousIsUnnamedRequest).toBe(false);
      expect(metadata[1].previousIsUnnamedRequest).toBe(false);
    });

    it('returns false when an unnamed request follows a response', () => {
      const response = {
        id: 'msg-1',
        output: {
          generic: [{ response_type: MessageResponseTypes.TEXT }],
        },
      } as unknown as MessageResponse;
      const unnamedRequest = {
        id: 'msg-2',
        input: { text: 'question' },
      } as unknown as MessageRequest;

      const localItems = [
        createLocalMessageItem('msg-1', 'item-1'),
        createLocalMessageItem('msg-2', 'item-2'),
      ];
      const allMessages = {
        'msg-1': response,
        'msg-2': unnamedRequest,
      };

      const metadata = buildRenderableMessageMetadata(
        toDrawnItems(localItems, allMessages),
        ''
      );

      expect(metadata[0].previousIsUnnamedRequest).toBe(false);
      expect(metadata[1].previousIsUnnamedRequest).toBe(false);
    });
  });
});
