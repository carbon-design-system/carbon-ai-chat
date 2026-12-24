/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  ChatUIInstance,
  MessageRequest,
  GenericItem,
  MessageResponseTypes,
  TextItem,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

import { sendResponse } from './sendResponse';

function doCarousel(
  instance: ChatUIInstance,
  requestID?: MessageRequest['id']
) {
  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'Please select one item you would like to order:',
        } as TextItem,
        {
          items: [
            {
              body: [
                {
                  source: 'https://placehold.co/400x300',
                  response_type: 'image',
                },
                {
                  response_type: 'text',
                  text: '**Peach Colored Blouse**',
                },
                {
                  response_type: 'text',
                  text: "I'm baby beard cornhole gatekeep, lyft hoodie disrupt locavore raw denim meggings.",
                },
                {
                  response_type: 'text',
                  text: '#### $59.99\n&#9733;&#9733;&#9733;&#9733;&#9734;&#160;&#160;3 review(s)',
                },
              ],
              footer: [
                {
                  label: 'Select',
                  button_type: 'custom_event',
                  custom_event_name: 'alert_button',
                  user_defined: {
                    text: 'You selected!',
                  },
                  response_type: 'button',
                },
              ],
              response_type: 'card',
            },
            {
              body: [
                {
                  source: 'https://placehold.co/400x300',
                  response_type: 'image',
                },
                {
                  response_type: 'text',
                  text: '**Green Leopard Jacket**',
                },
                {
                  response_type: 'text',
                  text: 'Street art banjo vaporware, hot chicken marxism art party neutra quinoa sustainable activated charcoal.',
                },
                {
                  response_type: 'text',
                  text: '<h4><s>$179.99</s> $29.99</h4>\n&#9733;&#9733;&#9733;&#9733;&#9733;&#160;&#160;10 review(s)',
                },
              ],
              footer: [
                {
                  label: 'Select',
                  button_type: 'custom_event',
                  custom_event_name: 'alert_button',
                  user_defined: {
                    text: 'You selected!',
                  },
                  response_type: 'button',
                },
              ],
              response_type: 'card',
            },
            {
              body: [
                {
                  source: 'https://placehold.co/400x300',
                  response_type: 'image',
                },
                {
                  response_type: 'text',
                  text: '**Yellow Wool Hat**',
                },
                {
                  response_type: 'text',
                  text: 'Succulents skateboard adaptogen solarpunk semiotics, viral locavore palo santo.',
                },
                {
                  response_type: 'text',
                  text: '#### $29.99\n&#9733;&#9733;&#9733;&#9734;&#9734;&#160;&#160;5 review(s)',
                },
              ],
              footer: [
                {
                  label: 'Select',
                  button_type: 'custom_event',
                  custom_event_name: 'alert_button',
                  user_defined: {
                    text: 'You selected!',
                  },
                  response_type: 'button',
                },
              ],
              response_type: 'card',
            },
          ],
          response_type: 'carousel',
        } as unknown as GenericItem,
      ],
    },
  });
}

export { doCarousel };
