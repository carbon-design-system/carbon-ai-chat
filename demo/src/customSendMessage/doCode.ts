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
  CustomSendMessageOptions,
  MessageResponseTypes,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

import { CODE } from './constants';
import { doTextStreaming } from './doText';
import { sendResponse } from './sendResponse';

function doCode(instance: ChatUIInstance, requestID?: MessageRequest['id']) {
  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: CODE,
        },
      ],
    },
  });
}

function doCodeStreaming(
  instance: ChatUIInstance,
  requestOptions?: CustomSendMessageOptions,
  requestID?: MessageRequest['id']
) {
  doTextStreaming(
    instance,
    CODE,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    requestOptions,
    requestID
  );
}

export { doCode, doCodeStreaming };
