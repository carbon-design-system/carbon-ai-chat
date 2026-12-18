/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The state fields the chat always
 * sets were optional in 1.x and are required in 2.0.0, so an object a host builds must supply them.
 * `humanAgent.availability` stays optional. Fields on the objects hosts receive stay optional.
 */

import {
  MessageResponseTypes,
  ErrorType,
  type MessageItem,
  type ChatState,
  type ErrorData,
  type ChatUIErrorData,
  type ChatUIState,
  type HumanAgentState,
} from '../../../src/aiChatEntry';

/** A state object written against the 1.x types, with none of the fields 1.x added as optional. */
export const olderSdkState: ChatState = {
  messages: [],
  status: 'ready',
  // @ts-expect-error 2.0.0 requires the human agent fields the chat always sets.
  humanAgent: {
    isConnected: false,
    isConnecting: false,
    isSuspended: false,
    responseUserProfiles: {},
  },
  activeResponseID: null,
};

// @ts-expect-error 2.0.0 requires the root fields the chat always sets.
export const olderRootState: ChatState = {
  messages: [],
  status: 'ready',
  humanAgent: {
    isConnected: false,
    isConnecting: false,
    isSuspended: false,
    responseUserProfiles: {},
    isScreenSharing: false,
    isReconnecting: false,
    isTyping: false,
    isUploadingFile: false,
  },
  activeResponseID: null,
};

/** A complete state object, with no `availability`. */
export const completeSdkState: ChatState = {
  messages: [],
  messageItems: [],
  status: 'ready',
  error: null,
  pendingUploads: [],
  hasInFlightUploads: false,
  isRestarting: false,
  humanAgent: {
    isConnected: false,
    isConnecting: false,
    isSuspended: false,
    responseUserProfiles: {},
    isScreenSharing: false,
    isReconnecting: false,
    isTyping: false,
    isUploadingFile: false,
  },
  activeResponseID: null,
};

/** Each line fails to compile if its field becomes optional, or, for `availability`, required. */
type IsOptional<T, K extends keyof T> =
  object extends Pick<T, K> ? true : false;
type IsRequired<T, K extends keyof T> =
  object extends Pick<T, K> ? false : true;

export const errorRequired: IsRequired<ChatState, 'error'> = true;
export const pendingUploadsRequired: IsRequired<ChatState, 'pendingUploads'> =
  true;
export const hasInFlightUploadsRequired: IsRequired<
  ChatState,
  'hasInFlightUploads'
> = true;
export const isRestartingRequired: IsRequired<ChatState, 'isRestarting'> = true;
export const messageItemsRequired: IsRequired<ChatState, 'messageItems'> = true;
export const messageItemsRequiredOnUI: IsRequired<ChatUIState, 'messageItems'> =
  true;

export const isScreenSharingRequired: IsRequired<
  HumanAgentState,
  'isScreenSharing'
> = true;
export const isReconnectingRequired: IsRequired<
  HumanAgentState,
  'isReconnecting'
> = true;
export const isTypingRequired: IsRequired<HumanAgentState, 'isTyping'> = true;
export const isUploadingFileRequired: IsRequired<
  HumanAgentState,
  'isUploadingFile'
> = true;
export const availabilityOptional: IsOptional<HumanAgentState, 'availability'> =
  true;

export const olderErrorData: ErrorData = {
  errorType: ErrorType.MESSAGE_COMMUNICATION,
  message: 'failed',
};

export const olderOnErrorData: ChatUIErrorData = {
  errorType: ErrorType.MESSAGE_COMMUNICATION,
  message: 'failed',
  catastrophicErrorType: false,
};

export const sdkMessageItem: MessageItem = {
  id: 'message-1:i:0',
  messageID: 'message-1',
  kind: 'response',
  item: { response_type: MessageResponseTypes.TEXT },
  status: 'complete',
  origin: 'live',
};
