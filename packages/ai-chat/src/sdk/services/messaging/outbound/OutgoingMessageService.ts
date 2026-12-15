/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import { inputItemData } from '../../../schema/inputItemData';
import type {
  MessageInputType,
  MessageRequest,
  MessageResponseTypes,
  StructuredData,
} from '../../../../types/messaging/Messages';

class OutgoingMessageService {
  prepareTextRequest(
    text: string,
    id: string,
    timestamp: number,
    threadID: string,
    messageType: MessageInputType.TEXT
  ): MessageRequest {
    return {
      input: { text, message_type: messageType },
      id,
      thread_id: threadID,
      history: { timestamp },
      ui_state_internal: { from_history: false },
    };
  }

  prepareStructuredData(existing: StructuredData, pending: StructuredData) {
    const usedPendingData = Boolean(pending && !existing);
    return {
      usedPendingData,
      structuredData: usedPendingData ? cloneDeep(pending) : undefined,
    };
  }

  originalText(message: MessageRequest): string {
    return message.history?.label || message.input.text;
  }

  prepareLocalItem(
    message: MessageRequest,
    originalUserText: string,
    id: string,
    responseType: MessageResponseTypes.TEXT
  ) {
    const localMessage = inputItemData(
      message,
      originalUserText,
      id,
      responseType
    );
    return { localMessage };
  }

  copyRequest(message: MessageRequest): MessageRequest {
    return cloneDeep(message);
  }
}

/** The one instance the send paths share; it holds no state. */
const outgoingMessageService = new OutgoingMessageService();

export { OutgoingMessageService, outgoingMessageService };
