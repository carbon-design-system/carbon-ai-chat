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
  MessageResponseTypes,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

import { sendResponse } from './sendResponse';

function doPreviewCard(
  instance: ChatUIInstance,
  preferredLocation?: 'start' | 'end',
  requestID?: MessageRequest['id']
) {
  const workspaceID = uuid();

  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'Here is a plan for optimizing excess inventory.',
        },
        {
          title: 'Optimizing excess inventory',
          subtitle: `Workspace id ${workspaceID} Created on: ${new Date().toLocaleDateString()}`,
          response_type: MessageResponseTypes.PREVIEW_CARD,
          workspace_options: {
            preferredLocation,
          },
          workspace_id: workspaceID,
          additional_data: {
            data: 'some additional data for the workspace',
          },
        },
      ],
    },
  });
}

export { doPreviewCard };
