/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The prebuilt chat's types keep
 * every member they had under their 1.x names, apart from the `ID` casing 2.0 gives
 * `activeResponseID`, and each shared type holds exactly the members the
 * prebuilt chat and a conversation with no interface both use. A prebuilt-only member added to a
 * shared type fails here, and so does a member dropped from a prebuilt type.
 */

import type {
  ChatConfig,
  ChatInstance,
  ChatInstanceMessaging,
  ChatState,
  ChatUIConfig,
  ChatUIInstance,
  ChatUIState,
  ErrorData,
  LifecycleConfig,
  MessagingConfig,
  ServiceDeskConfig,
  UploadConfig,
} from '../../../src/serverEntry';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

/** True when every name in `Names` is a key of `T`. */
type HasKeys<T, Names extends PropertyKey> = [Names] extends [keyof T]
  ? true
  : false;

// The members of the 1.x `ChatInstance`, `PublicConfig`, and `PublicChatState`, frozen. The one
// change is the `ID` casing of `activeResponseID`.
export const chatUIInstanceKeeps1x: HasKeys<
  ChatUIInstance,
  | 'changeView'
  | 'customPanels'
  | 'destroySession'
  | 'doAutoScroll'
  | 'getState'
  | 'input'
  | 'messaging'
  | 'off'
  | 'on'
  | 'once'
  | 'requestFocus'
  | 'restartConversation'
  | 'scrollToMessage'
  | 'send'
  | 'serviceDesk'
  | 'serviceManager'
  | 'state'
  | 'updateAssistantUnreadIndicatorVisibility'
  | 'updateCatastrophicErrorPanel'
  | 'updateInputFieldVisibility'
  | 'updateInputIsDisabled'
  | 'updateIsChatLoadingCounter'
  | 'updateIsMessageLoadingCounter'
  | 'writeableElements'
> = true;

export const chatUIConfigKeeps1x: HasKeys<
  ChatUIConfig,
  | 'aiEnabled'
  | 'assistantAvatarUrl'
  | 'assistantName'
  | 'debug'
  | 'disableCustomElementMobileEnhancements'
  | 'disclaimer'
  | 'exposeServiceManagerForTesting'
  | 'header'
  | 'hideAvatar'
  | 'history'
  | 'homescreen'
  | 'injectCarbonTheme'
  | 'input'
  | 'isReadonly'
  | 'keyboardShortcuts'
  | 'launcher'
  | 'layout'
  | 'lifecycle'
  | 'locale'
  | 'markdown'
  | 'messaging'
  | 'namespace'
  | 'onError'
  | 'openChatByDefault'
  | 'persistFeedback'
  | 'persistedState'
  | 'serviceDesk'
  | 'serviceDeskFactory'
  | 'shouldSanitizeHTML'
  | 'shouldTakeFocusIfOpensAutomatically'
  | 'strings'
  | 'upload'
> = true;

export const chatUIStateKeeps1x: HasKeys<
  ChatUIState,
  | 'activeResponseID'
  | 'customPanels'
  | 'disclaimersAccepted'
  | 'error'
  | 'hasInFlightUploads'
  | 'hasSentNonWelcomeMessage'
  | 'history'
  | 'homeScreenState'
  | 'humanAgent'
  | 'input'
  | 'isHydratingCounter'
  | 'isMessageLoadingCounter'
  | 'isMessageLoadingText'
  | 'isRestarting'
  | 'launcherIsExpanded'
  | 'launcherShouldStartCallToActionCounterIfEnabled'
  | 'messageItems'
  | 'messages'
  | 'pendingUploads'
  | 'showUnreadIndicator'
  | 'status'
  | 'version'
  | 'viewState'
  | 'wasLoadedFromBrowser'
  | 'workspace'
> = true;

// `ChatUIState` is a type alias, so it can't name `ChatState` in a heritage clause. It extends it
// by assignment instead.
export const chatUIStateIsChatState: ChatState = {} as ChatUIState;

// The shared types: exactly the members of the 1.x-era SDK bases, minus what only the SDK reads.
export const sharedInstance: Equal<
  keyof ChatInstance,
  'messaging' | 'off' | 'on' | 'once' | 'serviceDesk' | 'state'
> = true;

export const sharedInstanceMessaging: Equal<
  keyof ChatInstanceMessaging,
  | 'addFile'
  | 'clearConversation'
  | 'clearError'
  | 'failTurn'
  | 'insertHistory'
  | 'removeFile'
  | 'removeMessages'
  | 'restartConversation'
  | 'send'
  | 'stop'
  | 'upsertMessage'
> = true;

export const sharedConfig: Equal<
  keyof ChatConfig,
  | 'debug'
  | 'isReadonly'
  | 'lifecycle'
  | 'messaging'
  | 'namespace'
  | 'onError'
  | 'serviceDesk'
  | 'serviceDeskFactory'
  | 'upload'
> = true;

export const sharedState: Equal<
  keyof ChatState,
  | 'activeResponseID'
  | 'error'
  | 'hasInFlightUploads'
  | 'humanAgent'
  | 'isRestarting'
  | 'messageItems'
  | 'messages'
  | 'pendingUploads'
  | 'status'
> = true;

export const sharedMessagingConfig: Equal<
  keyof MessagingConfig,
  | 'customLoadHistory'
  | 'customSendMessage'
  | 'messageTimeoutSecs'
  | 'skipWelcome'
> = true;

export const sharedLifecycleConfig: Equal<
  keyof LifecycleConfig,
  'releaseGraceMs'
> = true;

export const sharedUploadConfig: Equal<
  keyof UploadConfig,
  'accept' | 'maxFileSizeBytes' | 'maxFiles' | 'onFileUpload'
> = true;

// `skipConnectHumanAgentCard` is shared: the conversation, not the view, starts the agent chat.
export const sharedServiceDeskConfig: Equal<
  keyof ServiceDeskConfig,
  | 'agentJoinTimeoutSeconds'
  | 'allowReconnect'
  | 'availabilityTimeoutSeconds'
  | 'skipConnectHumanAgentCard'
> = true;

export const sharedErrorData: Equal<
  keyof ErrorData,
  'errorType' | 'message' | 'messageID' | 'otherData'
> = true;
