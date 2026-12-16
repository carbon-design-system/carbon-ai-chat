/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';
import { MessageState } from '../../../../types/config/MessagingConfig';
import type { MessageResponse } from '../../../../types/messaging/Messages';

/**
 * Checks an updater's result and returns the message the chat writes onto. That is a copy, unless the
 * updater returned the `previous` copy the chat handed it, so the caller's own object stays as it was.
 */
function prepareUpsertMessage(
  result: MessageResponse,
  previous: MessageResponse | undefined
): MessageResponse {
  if (result === null || result === undefined) {
    throw new TypeError(
      'upsertMessage: updater must return a MessageResponse, received null/undefined.'
    );
  }
  if (typeof result !== 'object') {
    throw new TypeError(
      'upsertMessage: updater must return a MessageResponse object.'
    );
  }

  return result === previous ? result : cloneDeep(result);
}

function transitionOf(
  previousState: MessageState | undefined,
  nextState: MessageState
) {
  const willFireReceive =
    nextState === MessageState.COMPLETE &&
    previousState !== MessageState.COMPLETE;
  const settlesMessage =
    willFireReceive ||
    (nextState === MessageState.ERROR && previousState !== MessageState.ERROR);
  return { willFireReceive, settlesMessage };
}

export { prepareUpsertMessage, transitionOf };
