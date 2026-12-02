/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A reply that shows the brand color on the chat's interactive pieces.
 *
 * Demonstrates: a markdown link and two `button` items, one primary and one
 * tertiary. Together they paint every brand token the chat uses in a reply:
 * `link-primary` and its hover, `button-primary` and `button-tertiary` with
 * their hover and active states, and `focus` on each of them.
 *
 * APIs exercised:
 *   - `ChatInstance.messaging.addMessage`
 *   - `MessageResponseTypes.TEXT`, `MessageResponseTypes.BUTTON`
 *   - `ButtonItemType.POST_BACK`
 *   - `CHAT_BUTTON_KIND.TERTIARY`
 *
 * Start reading at: `sendBrandReply` below.
 */

import {
  ButtonItemType,
  CHAT_BUTTON_KIND,
  ChatInstance,
  MessageResponseTypes,
} from '@carbon/ai-chat';

const BRAND_TEXT = `Links, buttons, and focus rings use the brand color. Read more about [Carbon color tokens](https://carbondesignsystem.com/elements/color/tokens/).`;

function sendBrandReply(instance: ChatInstance) {
  instance.messaging.addMessage({
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: BRAND_TEXT,
        },
        {
          // With no `kind`, a button is primary and reads `button-primary`.
          response_type: MessageResponseTypes.BUTTON,
          button_type: ButtonItemType.POST_BACK,
          label: 'Show the text reply',
          value: { input: { text: 'text' } },
        },
        {
          // A tertiary button reads `button-tertiary` for its border and text.
          response_type: MessageResponseTypes.BUTTON,
          button_type: ButtonItemType.POST_BACK,
          kind: CHAT_BUTTON_KIND.TERTIARY,
          label: 'Show the brand reply again',
          value: { input: { text: 'brand' } },
        },
      ],
    },
  });
}

export { sendBrandReply };
