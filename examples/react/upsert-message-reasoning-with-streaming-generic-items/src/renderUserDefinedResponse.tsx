/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { RenderUserDefinedState } from '@carbon/ai-chat';
import React from 'react';

import {
  isReasoningSummaryData,
  ReasoningSummaryCard,
} from './ReasoningSummaryCard';

function renderUserDefinedResponse(state: RenderUserDefinedState) {
  const { messageItem } = state;
  if (!messageItem) {
    return undefined;
  }

  const userDefined = messageItem.user_defined;
  if (isReasoningSummaryData(userDefined)) {
    return <ReasoningSummaryCard data={userDefined} />;
  }
  return undefined;
}

export { renderUserDefinedResponse };
