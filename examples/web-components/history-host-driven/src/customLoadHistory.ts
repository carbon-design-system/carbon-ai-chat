/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Mock implementation of `PublicConfig.messaging.customLoadHistory`.
 *
 * Demonstrates: returning a deterministic alternating sequence of
 * `MessageRequest` and `MessageResponse` items wrapped as `HistoryItem`
 * entries so the chat can rehydrate a conversation on cold start.
 *
 * APIs exercised:
 *   - `HistoryItem`, `MessageRequest`, `MessageResponse`
 *   - `MessageInputType.TEXT`, `MessageResponseTypes.TEXT`
 *
 * Start reading at: `customLoadHistory`.
 */

import {
  ChatUIInstance,
  HistoryItem,
  MessageInputType,
  MessageRequest,
  MessageResponse,
  MessageResponseTypes,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

// Replace with a real production implementation.
function generateHistoryItem(isResponse: boolean): HistoryItem {
  const requestTexts = [
    'Lorem ipsum dolor sit amet.',
    'Can you help me with something?',
    'I need assistance with this task.',
    'What do you think about this?',
    'Could you explain that to me?',
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    'Simple question here.',
    'Tell me more about this topic please.',
    'How does this work exactly?',
    "I'm looking for information about something specific.\n\nCan you provide details on how to approach this problem?",
    'Quick question about the process.',
  ];

  const responseTexts = [
    '**Bold text** with some *italic* formatting.',
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit.\n\nSed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.\n\n## Heading\n\nDuis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
    'Quick single line with `code` snippet.',
    '### Another heading\n\nExcepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.\n\n- Bullet point one\n- Bullet point two\n- Bullet point three',
    'Simple text without formatting.',
    'Medium length paragraph about something interesting. This text should be long enough to span multiple lines but not too overwhelming to read in the chat interface.',
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.\n\n> This is a blockquote with some important information that stands out from the regular text.\n\nUt enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
    "Here's a detailed response with formatting:\n\n1. First point\n2. Second point\n3. Third point\n\nAnd some additional context below.",
  ];

  const randomText = isResponse
    ? responseTexts[Math.floor(Math.random() * responseTexts.length)]
    : requestTexts[Math.floor(Math.random() * requestTexts.length)];
  const randomId = uuid();

  if (isResponse) {
    const messageResponse: MessageResponse = {
      id: randomId,
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.TEXT,
            text: randomText,
          },
        ],
      },
    };

    return {
      message: messageResponse,
      time: new Date().toISOString(),
    };
  } else {
    const messageRequest: MessageRequest = {
      id: randomId,
      input: {
        text: randomText,
        message_type: MessageInputType.TEXT,
      },
    };

    return {
      message: messageRequest,
      time: new Date().toISOString(),
    };
  }
}

// Replace with a real production implementation.
async function customLoadHistory(_instance: ChatUIInstance, count = 20) {
  // Force an odd length so the conversation ends on a response item rather
  // than dangling on a user request, which matches a realistic history shape.
  const adjustedCount = count % 2 === 0 ? count + 1 : count;

  const history: HistoryItem[] = [];
  for (let i = 0; i < adjustedCount; i++) {
    // Even indices are responses; odd indices are user requests so the
    // alternation reads as response/request/response/request from the top.
    const isResponse = i % 2 === 0;
    history.push(generateHistoryItem(isResponse));
  }
  return history;
}

export { customLoadHistory };
