/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { prepareChunkValues, applyChunkData } from './prepareChunk';
import cloneDeep from 'lodash-es/cloneDeep.js';
import type { MessageResponse } from '../../../../types/messaging/Messages';
import { prepareReceivedMessage } from './prepareReceivedMessage';
import { prepareUpsertMessage, transitionOf } from './prepareUpsertMessage';

class IncomingMessageService {
  prepareChunkValues = prepareChunkValues;

  applyChunkData = applyChunkData;

  prepareReceivedMessage = prepareReceivedMessage;

  prepareUpsertMessage = prepareUpsertMessage;

  transitionOf = transitionOf;

  copyNativeMessage(message: MessageResponse): MessageResponse {
    return cloneDeep(message);
  }

  /**
   * Checks that `pre:receive` handlers left the message's identity alone. An ID a handler cleared comes back; any
   * other change to `id` or `request_id` throws a `TypeError` that names `method`.
   */
  restoreReceiveIdentity(
    message: MessageResponse,
    id: string,
    requestID: string | undefined,
    method: string
  ) {
    if (message.id === undefined || message.id === null || message.id === '') {
      message.id = id;
    } else if (message.id !== id) {
      throw new TypeError(
        `${method}: pre:receive handler changed message id from "${id}" to "${message.id}".`
      );
    }
    if (message.request_id !== requestID) {
      throw new TypeError(
        `${method}: pre:receive handler changed request_id from "${requestID}" to "${message.request_id}".`
      );
    }
  }
}

export { IncomingMessageService };
