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
  IFrameItem,
  MessageResponseTypes,
  TextItem,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

import { sendResponse } from './sendResponse';

function doIFrame(instance: ChatUIInstance, requestID?: MessageRequest['id']) {
  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'You can show an iframe either in a hero card that opens up a panel, or inline.',
        } as TextItem,
        {
          source:
            'https://web-chat.assistant.test.watson.cloud.ibm.com/assets/iframe-example.html',
          response_type: MessageResponseTypes.IFRAME,
          image_url: 'https://placehold.co/800x450',
          description:
            'An example page to test url unfurling and iframe permissions for the iframe response type.',
          title: 'IFrame example panel',
        } as IFrameItem,
        {
          source:
            'https://web-chat.assistant.test.watson.cloud.ibm.com/assets/iframe-example.html',
          response_type: MessageResponseTypes.IFRAME,
          image_url: 'https://placehold.co/800x450',
          description:
            'An example page to test url unfurling and iframe permissions for the iframe response type.',
          title: 'An inline display of an iframe',
          display: 'inline',
        } as IFrameItem,
      ],
    },
  });
}

export { doIFrame };
