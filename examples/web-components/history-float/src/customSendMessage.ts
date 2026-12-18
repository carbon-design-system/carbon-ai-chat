/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Mock `customSendMessage` for the chat history (float) example.
 *
 * Demonstrates: a fully client-side back-end that returns either a
 * single `addMessage` payload or a streamed response via
 * `addMessageChunk`, including stop/abort handling.
 *
 * APIs exercised:
 *   - `PublicConfig.messaging.customSendMessage`
 *   - `instance.messaging.addMessage`
 *   - `instance.messaging.addMessageChunk`
 *   - `CustomSendMessageOptions.signal`
 *
 * Start reading at: `customSendMessage`.
 */

import {
  ChatUIInstance,
  CustomSendMessageOptions,
  MessageRequest,
  MessageResponseTypes,
  StreamChunk,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

async function sleep(milliseconds: number) {
  await new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

const WELCOME_TEXT = `Welcome to this example of a custom back-end. This back-end is mocked entirely on the client side. It does not show all potential functionality.

You can try the following responses:

- stream text
- text
`;

const TEXT =
  `Lorem ipsum odor amet, consectetuer adipiscing elit. \`Inline Code Venenatis\` aliquet non platea elementum morbi porta accumsan. Tortor libero consectetur dapibus volutpat porta vestibulum.

Quam scelerisque platea ridiculus sem placerat pharetra sed. Porttitor per massa venenatis fusce fusce ad cras. Vel congue semper, rhoncus tempus nisl nam. Purus molestie tristique diam himenaeos sapien lacus.

| Lorem        | Ipsum      | Odor    | Amet      |
|--------------|------------|---------|-----------|
| consectetuer | adipiscing | elit    | Venenatis |
| 0            | 1          | 2       | 3         |
| bibendum     | enim       | blandit | quis      |


- consectetuer
- adipiscing
- elit
- Venenatis

` +
  '\n```python\n' +
  `import random

def generate_lorem_ipsum(paragraphs=1):
    # Base words for Lorem Ipsum
    lorem_words = (
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor "
        "incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud "
        "exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure "
        "dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. "
        "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt "
        "mollit anim id est laborum."
    ).split()

    # Function to generate a random sentence
    def random_sentence():
        sentence_length = random.randint(4, 12)
        sentence = random.sample(lorem_words, sentence_length)
        return " ".join(sentence).capitalize() + "."

    # Function to generate a paragraph
    def random_paragraph():
        sentence_count = random.randint(3, 6)
        return " ".join(random_sentence() for _ in range(sentence_count))
        
    # Generate the requested number of paragraphs
    return "\\n\\n".join(random_paragraph() for _ in range(paragraphs))

# Example usage
print(generate_lorem_ipsum(2))  # Generates 2 paragraphs of Lorem Ipsum text
` +
  '\n\n```';

const WORD_DELAY = 40;

// Simulates a streamed assistant reply by emitting partial text chunks on a fixed cadence. Replace with a real production implementation that pipes back-end stream events into `addMessageChunk`.
async function doFakeTextStreaming(
  instance: ChatUIInstance,
  signal?: AbortSignal
) {
  const responseID = uuid();
  const words = TEXT.split(' ');
  let isCanceled = false;
  let lastStreamedIndex = -1;
  const timeouts: number[] = [];

  // Aborts pending word emissions when the user clicks stop or the chat is reset, so the simulated stream cleans up promptly.
  const abortHandler = () => {
    isCanceled = true;
    // Cancels every queued word so no late chunks leak into the UI after abort.
    timeouts.forEach((timeoutId) => clearTimeout(timeoutId));
  };
  signal?.addEventListener('abort', abortHandler);

  try {
    words.forEach((word, index) => {
      const timeoutId = setTimeout(() => {
        if (!isCanceled) {
          lastStreamedIndex = index;
          instance.messaging.addMessageChunk({
            partial_item: {
              response_type: MessageResponseTypes.TEXT,
              text: `${word} `,
              streaming_metadata: {
                id: '1',
                cancellable: true,
              },
            },
            streaming_metadata: {
              response_id: responseID,
            },
          });
        }
      }, index * WORD_DELAY);
      timeouts.push(timeoutId as unknown as number);
    });

    // Poll instead of one long sleep, so Stop ends the turn within 100 ms
    // rather than after the whole stream's duration.
    const totalDelay = words.length * WORD_DELAY;
    const startTime = Date.now();
    while (!isCanceled && Date.now() - startTime < totalDelay) {
      await sleep(100);
    }

    if (!isCanceled) {
      const completeItem = {
        response_type: MessageResponseTypes.TEXT,
        text: `${TEXT}\n\nMore stuff on the end when adding as a complete item.`,
        streaming_metadata: {
          id: '1',
        },
      };
      instance.messaging.addMessageChunk({
        complete_item: completeItem,
        streaming_metadata: {
          response_id: responseID,
        },
      } as StreamChunk);

      const finalResponse = {
        id: responseID,
        output: {
          generic: [completeItem],
        },
      };

      instance.messaging.addMessageChunk({
        final_response: finalResponse,
      } as StreamChunk);
    } else {
      // Emits a `stream_stopped` payload holding only the streamed words, so the chat reconciles a partial answer when streaming is aborted mid-flight.
      const streamedText =
        lastStreamedIndex >= 0
          ? words.slice(0, lastStreamedIndex + 1).join(' ') + ' '
          : '';
      const completeItem = {
        response_type: MessageResponseTypes.TEXT,
        text: streamedText,
        streaming_metadata: {
          id: '1',
          stream_stopped: true,
        },
      };
      instance.messaging.addMessageChunk({
        complete_item: completeItem,
        streaming_metadata: {
          response_id: responseID,
        },
      } as StreamChunk);

      const finalResponse = {
        id: responseID,
        output: {
          generic: [completeItem],
        },
      };

      instance.messaging.addMessageChunk({
        final_response: finalResponse,
      } as StreamChunk);
    }
  } finally {
    signal?.removeEventListener('abort', abortHandler);
  }
}

// Mock back-end entry point routing the user's text to a canned response. Replace with a real production implementation backed by your service.
async function customSendMessage(
  request: MessageRequest,
  requestOptions: CustomSendMessageOptions,
  instance: ChatUIInstance
) {
  // Empty text is treated as the chat opening event, so respond with the welcome message that lists supported demo commands.
  if (request.input.text === '') {
    instance.messaging.addMessage({
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.TEXT,
            text: WELCOME_TEXT,
          },
        ],
      },
    });
  } else {
    switch (request.input.text) {
      case 'text':
        instance.messaging.addMessage({
          output: {
            generic: [
              {
                response_type: MessageResponseTypes.TEXT,
                text: TEXT,
              },
            ],
          },
        });
        break;
      case 'stream text':
        doFakeTextStreaming(instance as ChatUIInstance, requestOptions.signal);
        break;
      default:
        instance.messaging.addMessage({
          output: {
            generic: [
              {
                response_type: MessageResponseTypes.TEXT,
                text: WELCOME_TEXT,
              },
            ],
          },
        });
    }
  }
}

export { customSendMessage };
