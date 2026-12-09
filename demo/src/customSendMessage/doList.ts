/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ChatUIInstance, MessageRequest } from '@carbon/ai-chat';

import { UNORDERED_LIST } from './constants';
import { doText } from './doText';

function doList(instance: ChatUIInstance, requestID?: MessageRequest['id']) {
  return doText(
    instance,
    UNORDERED_LIST,
    undefined,
    undefined,
    undefined,
    undefined,
    requestID
  );
}

export { doList };
