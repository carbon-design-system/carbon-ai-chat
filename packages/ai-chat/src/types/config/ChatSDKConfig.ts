/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKInstance } from '../instance/ChatSDKInstance';
import type { PersistedHumanAgentState } from '../state/PersistedHumanAgentState';
import type { ChatSDKConfigMessaging } from './ChatSDKConfigMessaging';
import type { ErrorData } from './ChatSDKErrorData';
import type { ChatSDKLifecycleConfig } from './ChatSDKLifecycleConfig';
import type { ChatSDKPersistedStateConfig } from './ChatSDKPersistedStateConfig';
import type { ChatSDKServiceDeskConfig } from './ChatSDKServiceDeskConfig';
import type { ChatSDKUploadConfig } from './ChatSDKUploadConfig';
import type {
  ServiceDesk,
  ServiceDeskFactoryParameters,
} from './ServiceDeskConfig';

/**
 * The configuration of a conversation with no interface. A setting belongs here when the conversation
 * behaves differently without it, even with nothing drawn. {@link PublicConfig} extends it with every
 * interface setting.
 *
 * A callback written for this config works unchanged on {@link PublicConfig}. A callback that uses an
 * interface member, such as {@link ChatInstance.requestFocus}, fails to compile here.
 *
 * A `createChatSDK` function that starts a conversation with no interface arrives with the
 * `@carbon/ai-chat/sdk` entry point in a 2.x minor release.
 *
 * @typeParam I The instance every callback receives. Defaults to the instance of a conversation
 * with no interface; {@link PublicConfig} passes {@link ChatInstance}.
 * @category SDK
 */
export interface ChatSDKConfig<I extends ChatSDKInstance = ChatSDKInstance> {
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
    parameters: ServiceDeskFactoryParameters<I>
  ) => Promise<ServiceDesk>;

  /**
   * Settings for the service desk.
   */
  serviceDesk?: ChatSDKServiceDeskConfig;

  /**
   * Separates this chat from other chats on the same page. It is added to everything that must be
   * unique, such as session keys. Must be 64 characters or fewer. It also names the conversation:
   * a chat started on the same namespace inside the grace window picks up the running one, and two
   * live chats on one namespace, or both without one, collide.
   *
   * 1.x doesn't check the length. In 2.0.0 a longer namespace is truncated to 64 characters, with a
   * console warning.
   */
  namespace?: string;

  /**
   * Settings for sending messages and loading history.
   */
  messaging?: ChatSDKConfigMessaging<I>;

  /**
   * Blocks sending, for displaying a past conversation.
   */
  isReadonly?: boolean;

  /**
   * Saves and restores the human agent connection, so a reload can reconnect to a live human agent
   * conversation. Only the connection is saved; the conversation's messages come back through
   * {@link PublicConfigMessaging.customLoadHistory}.
   */
  humanAgentState?: ChatSDKPersistedStateConfig<PersistedHumanAgentState>;

  /**
   * The limits {@link ChatInstanceMessaging.addFile} checks, and the `onFileUpload` that
   * transfers each file.
   */
  upload?: ChatSDKUploadConfig;

  /**
   * How long the conversation outlives the code that started it.
   */
  lifecycle?: ChatSDKLifecycleConfig;
}
