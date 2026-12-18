/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import { inputItemData } from '../../../schema/inputItemData.js';
import { outputItemData } from '../../../schema/outputItemData.js';
import type { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';
import type {
  GenericItem,
  MessageInput,
  MessageInputType,
  MessageRequest,
  MessageResponse,
  MessageResponseTypes,
  StructuredData,
} from '../../../../types/messaging/Messages.js';

/**
 * The fields `messaging.updateRequest` may change on a sent request: `input.text` and
 * `input.display_content`, which may be `null` to remove it. Typed as the whole input so the
 * check below can name the fields it refuses.
 */
interface RequestEdit {
  input?: MessageInput;
}

/** Each part of a {@link RequestEdit}, with the fields it may hold. */
const REQUEST_EDIT_FIELDS: Record<string, string[]> = {
  input: ['text', 'display_content'],
};

function isPlainObject(value: object): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

  /**
   * Why `edit` isn't a {@link RequestEdit}, or `undefined` when it is. A field set to
   * `undefined` counts as left out.
   */
  requestEditError(edit: RequestEdit): string | undefined {
    if (!isPlainObject(edit)) {
      return 'The edit must be an object.';
    }
    for (const [part, value] of Object.entries(edit)) {
      const fields = REQUEST_EDIT_FIELDS[part];
      if (!fields) {
        return `It can't change edit.${part}, only input.text and input.display_content.`;
      }
      if (value === undefined) {
        continue;
      }
      if (!isPlainObject(value)) {
        return `edit.${part} must be an object.`;
      }
      for (const [field, fieldValue] of Object.entries(value)) {
        if (!fields.includes(field)) {
          return `It can't change edit.${part}.${field}, only input.text and input.display_content.`;
        }
        if (fieldValue === undefined) {
          continue;
        }
        if (field === 'display_content') {
          if (fieldValue !== null && !isPlainObject(fieldValue as object)) {
            return 'edit.input.display_content must be an object or null.';
          }
        } else if (typeof fieldValue !== 'string') {
          return `edit.${part}.${field} must be a string.`;
        }
      }
    }
    return undefined;
  }

  /**
   * Writes a checked {@link RequestEdit} onto `message`, in place. A `null` `display_content`
   * removes it.
   */
  applyRequestEdit(message: MessageRequest, edit: RequestEdit) {
    const { input } = edit;
    if (input?.text !== undefined) {
      message.input.text = input.text;
    }
    if (input?.display_content === null) {
      delete message.input.display_content;
    } else if (input?.display_content !== undefined) {
      message.input.display_content = cloneDeep(input.display_content);
    }
  }

  /** Whether `edit` changes what {@link originalText} reads. */
  editsOriginalText(edit: RequestEdit) {
    return edit.input?.text !== undefined;
  }

  /**
   * The bubble's local item after its request took an edit: the item carries the request's new
   * input, and the original text follows it when `refreshText` is set.
   */
  prepareEditedLocalItem(
    local: LocalMessageItem,
    message: MessageRequest,
    refreshText: boolean
  ): LocalMessageItem {
    const item = { ...local.item, text: message.input.text } as GenericItem &
      Pick<MessageInput, 'text' | 'display_content'>;
    if (message.input.display_content) {
      item.display_content = message.input.display_content;
    } else {
      delete item.display_content;
    }
    return {
      ...local,
      item,
      ui_state: refreshText
        ? { ...local.ui_state, originalUserText: this.originalText(message) }
        : local.ui_state,
    };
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

  prepareCancellation(
    title: string,
    id: string,
    timestamp: number,
    threadID: string,
    responseType: MessageResponseTypes.SYSTEM
  ): MessageResponse {
    return this.prepareResponse(
      { response_type: responseType, title },
      id,
      timestamp,
      threadID
    );
  }

  prepareInlineError(
    text: string,
    id: string,
    timestamp: number,
    localID: string,
    threadID: string,
    responseType: MessageResponseTypes.INLINE_ERROR
  ) {
    const originalMessage = this.prepareResponse(
      { response_type: responseType, text },
      id,
      timestamp,
      threadID
    );
    const localMessage = outputItemData(
      originalMessage.output.generic[0],
      originalMessage,
      localID
    );
    return { originalMessage, localMessage };
  }

  prepareResponseItem(
    item: GenericItem,
    message: MessageResponse,
    localID: string
  ) {
    return outputItemData(item, message, localID);
  }

  private prepareResponse(
    item: GenericItem,
    id: string,
    timestamp: number,
    threadID: string
  ): MessageResponse {
    return {
      output: { generic: [item] },
      id,
      thread_id: threadID,
      history: { timestamp },
      ui_state_internal: { from_history: false },
    };
  }

  copyRequest(message: MessageRequest): MessageRequest {
    return cloneDeep(message);
  }
}

/** The one instance the send, cancel and error paths share; it holds no state. */
const outgoingMessageService = new OutgoingMessageService();

export { OutgoingMessageService, outgoingMessageService };
export type { RequestEdit };
