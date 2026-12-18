/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatInstance } from '../instance/ChatSDKInstance';
import type { PersistedHumanAgentState } from '../state/PersistedHumanAgentState';
import type { MessagingConfig } from './ChatSDKConfigMessaging';
import type { ErrorData } from './ChatSDKErrorData';
import type { LifecycleConfig } from './ChatSDKLifecycleConfig';
import type { ChatSDKServiceDeskConfig } from './ChatSDKServiceDeskConfig';
import type { UploadConfig } from './ChatSDKUploadConfig';
import type { PersistedStateConfig } from './PersistedStateConfig';
import type {
  ServiceDesk,
  ServiceDeskConfig,
  ServiceDeskFactoryOptions,
} from './ServiceDeskConfig';

/**
 * The settings the prebuilt chat and a conversation with no interface share. A setting belongs here
 * when the conversation behaves differently without it, even with nothing drawn.
 * {@link ChatUIConfig} extends it with every interface setting.
 *
 * A callback written for this config works unchanged on {@link ChatUIConfig}. A callback that uses an
 * interface member, such as {@link ChatUIInstance.requestFocus}, fails to compile here.
 *
 * @typeParam I The instance every callback receives. Defaults to {@link ChatInstance}, the instance
 * of a conversation with no interface; {@link ChatUIConfig} passes {@link ChatUIInstance}.
 * @category Config
 * @category SDK
 */
export interface ChatConfig<I extends ChatInstance = ChatInstance> {
  /**
   * Called when a serious error occurs. Unlike an event handler, it can be called before the event
   * bus exists.
   */
  onError?: (data: ErrorData) => void;

  /**
   * Logs detailed messages to the console.
   */
  debug?: boolean;

  /**
   * Creates the {@link ServiceDesk} that connects the user to a human agent, when the conversation
   * asks for one.
   *
   * A new factory never cuts off a live human agent conversation: the running service desk stays
   * until that conversation ends, and the new factory takes over after it. To switch desks at
   * once, call `serviceDesk.endConversation()` before changing it. The factory is compared by
   * reference, so pass a stable function rather than a new one each time.
   */
  serviceDeskFactory?: (
    parameters: ServiceDeskFactoryOptions<I>
  ) => Promise<ServiceDesk>;

  /**
   * Settings for the service desk.
   */
  serviceDesk?: ServiceDeskConfig;

  /**
   * Separates this chat from other chats on the same page. It is added to everything that must be
   * unique, such as session keys. Must be 64 characters or fewer.
   *
   * 1.x doesn't check the length. In 2.0.0 a longer namespace is truncated to 64 characters, with a
   * console warning.
   */
  namespace?: string;

  /**
   * Settings for sending messages and loading history.
   */
  messaging?: MessagingConfig<I>;

  /**
   * Blocks sending, for displaying a past conversation.
   */
  isReadonly?: boolean;

  /**
   * The limits {@link ChatInstanceMessaging.addFile} checks, and the `onFileUpload` that
   * transfers each file.
   */
  upload?: UploadConfig;

  /**
   * How long the conversation outlives the code that started it.
   */
  lifecycle?: LifecycleConfig;
}

/**
 * The configuration of a conversation with no interface: {@link ChatConfig} plus the settings only
 * that conversation reads.
 *
 * A `createChatSDK` function that starts a conversation with no interface arrives with the
 * `@carbon/ai-chat/sdk` entry point in a 2.x minor release.
 *
 * @typeParam I The instance every callback receives.
 * @category SDK
 * @experimental
 */
export interface ChatSDKConfig<
  I extends ChatInstance = ChatInstance,
> extends ChatConfig<I> {
  /**
   * Settings for the service desk, including how to ask the user to share their screen.
   */
  serviceDesk?: ChatSDKServiceDeskConfig;

  /**
   * Saves and restores the human agent connection, so a reload can reconnect to a live human agent
   * conversation. Only the connection is saved; the conversation's messages come back through
   * {@link MessagingConfig.customLoadHistory}.
   */
  humanAgentState?: PersistedStateConfig<PersistedHumanAgentState>;
}
