/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  ButtonItemType,
  ChatUIInstance,
  MessageRequest,
  MessageResponseTypes,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import { BUTTON_KIND } from '@carbon/web-components/es/components/button/defs.js';

import { sendResponse } from './sendResponse';

function doImage(instance: ChatUIInstance, requestID?: MessageRequest['id']) {
  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          title: 'The image title (optional)',
          source: 'https://placehold.co/800x450',
          description: 'The image description (optional)',
          response_type: MessageResponseTypes.IMAGE,
        },
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'And now just an image by itself.',
        },
        {
          source: 'https://placehold.co/800x450',
          response_type: MessageResponseTypes.IMAGE,
        },
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'You can also use an image as a button.',
        },
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'This is a **url** button:',
        },
        {
          url: 'https://v10.carbondesignsystem.com/',
          kind: 'LINK',
          label: 'Carbon Design System',
          target: '_blank',
          image_url: 'https://placehold.co/800x450',
          button_type: ButtonItemType.URL,
          response_type: MessageResponseTypes.BUTTON,
        },
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'This is a **post_back** button:',
        },
        {
          label: 'Return a card',
          value: {
            input: {
              text: 'card',
            },
          },
          image_url: 'https://placehold.co/800x450',
          button_type: ButtonItemType.POST_BACK,
          response_type: MessageResponseTypes.BUTTON,
        },
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'This is a **show_panel** button:',
        },
        {
          kind: BUTTON_KIND.SECONDARY,
          panel: {
            body: [
              {
                source: 'https://placehold.co/800x450',
                response_type: MessageResponseTypes.IMAGE,
              },
              {
                response_type: MessageResponseTypes.TEXT,
                text: '### Peach Colored Blouse',
              },
              {
                response_type: MessageResponseTypes.TEXT,
                text: '#### $59.99\n&#9733;&#9733;&#9733;&#9733;&#9734;&#160;&#160;3 review(s)',
              },
              {
                response_type: MessageResponseTypes.TEXT,
                text: "I'm baby listicle synth migas air plant DSA cardigan helvetica fanny pack fit chillwave forage. Umami tacos subway tile sriracha skateboard activated charcoal roof party pinterest adaptogen ennui brunch bitters. Helvetica dreamcatcher viral fashion axe, coloring book four dollar toast vexillologist bushwick stumptown mumblecore slow-carb. Tote bag vinyl.",
              },
            ],
            title: 'Tanya panel',
            show_animations: false,
          },
          image_url: 'https://placehold.co/800x450',
          button_type: ButtonItemType.SHOW_PANEL,
          response_type: MessageResponseTypes.BUTTON,
        },
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'This is a **custom_event** button:',
        },
        {
          kind: BUTTON_KIND.TERTIARY,
          image_url: 'https://placehold.co/800x450',
          button_type: ButtonItemType.CUSTOM_EVENT,
          user_defined: {
            text: 'Alert from a picture!',
          },
          response_type: MessageResponseTypes.BUTTON,
          custom_event_name: 'alert_button',
        },
      ],
    },
  });
}

export { doImage };
