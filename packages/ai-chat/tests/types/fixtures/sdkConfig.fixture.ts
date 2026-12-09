/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. Every line must compile, and every
 * `@ts-expect-error` must fail to. The spec also reads the `*Probe` aliases to check that
 * `PublicConfig` is not assignable to `ChatSDKConfig`.
 */

import {
  ErrorType,
  ScreenShareState,
  ViewType,
  type ChatUIInstance,
  type ErrorData,
  type ChatUIErrorData,
  type PersistedHumanAgentState,
  type PersistableState,
  type PersistedStateConfig,
  type ChatUIConfig,
  type ChatUIMessagingConfig,
  type ServiceDesk,
  type ServiceDeskFactoryOptions,
  type ServiceDeskConfig,
} from '../../../src/serverEntry';
// The SDK base types stay out of the package entries in 1.x, so they come from their modules.
import type { ChatSDKConfig } from '../../../src/types/config/ChatSDKConfig';
import type { MessagingConfig } from '../../../src/types/config/ChatSDKConfigMessaging';
import type { ChatSDKPersistedStateConfig } from '../../../src/types/config/ChatSDKPersistedStateConfig';
import type { ChatSDKServiceDeskConfig } from '../../../src/types/config/ChatSDKServiceDeskConfig';
import type { ChatInstance } from '../../../src/types/instance/ChatSDKInstance';

declare const serviceDesk: ServiceDesk;

// ChatSDKConfig holds exactly the conversation settings that have a runtime in 1.x.
export const sdkConfigFields: Record<keyof ChatSDKConfig, true> = {
  onError: true,
  debug: true,
  serviceDeskFactory: true,
  serviceDesk: true,
  namespace: true,
  messaging: true,
  isReadonly: true,
  humanAgentState: true,
  upload: true,
  lifecycle: true,
};
export const sdkMessagingFields: Record<keyof MessagingConfig, true> = {
  skipWelcome: true,
  messageTimeoutSecs: true,
  customSendMessage: true,
  customLoadHistory: true,
};
export const sdkServiceDeskFields: Record<
  keyof ChatSDKServiceDeskConfig,
  true
> = {
  availabilityTimeoutSeconds: true,
  agentJoinTimeoutSeconds: true,
  allowReconnect: true,
  onScreenShareRequest: true,
};

// The screen-share hook gets a signal; a hook written without it still fits.
export const screenShareHookWithSignal: ChatSDKServiceDeskConfig = {
  onScreenShareRequest: ({ signal }) =>
    new Promise((resolve) => {
      signal.addEventListener('abort', () =>
        resolve(ScreenShareState.CANCELLED)
      );
    }),
};
export const screenShareHookWithoutOptions: ChatSDKServiceDeskConfig = {
  onScreenShareRequest: async () => ScreenShareState.DECLINED,
};
// The prebuilt chat's config has no screen-share hook; it always shows its modal.
export const prebuiltScreenShareHook: ServiceDeskConfig = {
  skipConnectHumanAgentCard: true,
  // @ts-expect-error onScreenShareRequest is SDK config only.
  onScreenShareRequest: async () => ScreenShareState.ACCEPTED,
};
export const sdkErrorFields: Record<keyof ErrorData, true> = {
  errorType: true,
  message: true,
  otherData: true,
  messageID: true,
};

// SDK callbacks receive the conversation; a view member fails to compile.
export const sdkMessaging: MessagingConfig = {
  customSendMessage: (_request, options, instance) => {
    const conversation: ChatInstance = instance;
    // @ts-expect-error SDK callbacks receive no view members.
    instance.changeView(ViewType.MAIN_WINDOW);
    return conversation.messaging.restartConversation().then(() => {
      options.signal.throwIfAborted();
    });
  },
  customLoadHistory: async (instance) => {
    // @ts-expect-error SDK callbacks receive no view members.
    instance.requestFocus();
    return [];
  },
};
export const sdkFactory: ChatSDKConfig['serviceDeskFactory'] = async (
  parameters
) => {
  // @ts-expect-error A factory on the SDK config receives no view members.
  parameters.instance.scrollToMessage('message-1');
  return serviceDesk;
};
export const sdkOnError: ChatSDKConfig['onError'] = (data) => {
  // @ts-expect-error The catastrophic-error flag belongs to the prebuilt chat.
  const catastrophic = data.catastrophicErrorType;
  return catastrophic ?? data.errorType === ErrorType.HYDRATION;
};

// SDK callbacks work unchanged on the full config.
export const prebuiltFromSdk: ChatUIConfig = {
  messaging: sdkMessaging,
  serviceDeskFactory: sdkFactory,
  onError: sdkOnError,
  namespace: 'support',
  isReadonly: false,
  debug: true,
  serviceDesk: { allowReconnect: false, skipConnectHumanAgentCard: true },
};

// Callbacks on the full config still receive ChatInstance, and onError still receives OnErrorData.
export const prebuilt: ChatUIConfig = {
  messaging: {
    customSendMessage: (_request, _options, instance) => {
      const full: ChatUIInstance = instance;
      full.requestFocus();
    },
    customLoadHistory: async (instance) => {
      await instance.changeView(ViewType.MAIN_WINDOW);
      return [];
    },
    messageLoadingIndicatorTimeoutSecs: 0,
    showStopButtonImmediately: true,
  },
  serviceDeskFactory: async (parameters) => {
    parameters.instance.scrollToMessage('message-1');
    return serviceDesk;
  },
  onError: (data) => {
    // Contextually typed, so this fails if PublicConfig stops restating onError with OnErrorData.
    const catastrophic: boolean | undefined = data.catastrophicErrorType;
    return catastrophic;
  },
};
export const prebuiltMessaging: MessagingConfig<ChatUIInstance> =
  {} as ChatUIMessagingConfig;
export const prebuiltServiceDesk: ChatSDKServiceDeskConfig =
  {} as ServiceDeskConfig;
export const prebuiltError: ErrorData = {} as ChatUIErrorData;
export const defaultFactoryInstance = (parameters: ServiceDeskFactoryOptions) =>
  parameters.instance.requestFocus();

// The SDK saves the human agent connection; the full config keeps persistedState instead.
export const sdkSaved: ChatSDKConfig = {
  humanAgentState: {
    initialState: {
      isConnected: true,
      isSuspended: false,
      responseUserProfiles: {},
    },
    onStateChange: (state: PersistedHumanAgentState) => state.isConnected,
  },
};
export const savedConnection: ChatSDKPersistedStateConfig<PersistedHumanAgentState> =
  sdkSaved.humanAgentState!;
export const prebuiltSaved: ChatUIConfig = {
  persistedState: {
    onStateChange: (state) => state.humanAgentState.isConnected,
  },
};
export const prebuiltSavedBase: ChatSDKPersistedStateConfig<PersistableState> =
  {} as PersistedStateConfig;
export const noHumanAgentState: ChatUIConfig = {
  // @ts-expect-error The full config saves the connection through persistedState.
  humanAgentState: {},
};

export type PublicConfigProbe = ChatUIConfig;
export type ChatSDKConfigProbe = ChatSDKConfig;
export type ChatSDKConfigForChatInstanceProbe = ChatSDKConfig<ChatUIInstance>;
