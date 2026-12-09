/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatConfig, ChatSDKConfig } from '../config/ChatSDKConfig';
import type { ErrorData } from '../config/ChatSDKErrorData';
import type { ChatUIErrorData } from '../config/ErrorConfig';
import type { HomeScreenConfig } from '../config/HomeScreenConfig';
import type { LanguagePack } from '../config/LanguagePack';
import type { ChatUILifecycleConfig } from '../config/LifecycleConfig';
import type { PersistedStateConfig } from '../config/PersistedStateConfig';
import type { ChatUIMessagingConfig } from '../config/PublicConfigMessaging';
import type { ServiceDeskConfig } from '../config/ServiceDeskConfig';
import type { ChatUIUploadConfig } from '../config/UploadConfig';
import type { ChatUIInstance } from '../instance/ChatInstance';
import type { ConversationStatus } from '../instance/PublicChatState';
import type { DeepPartial } from '../utilities/DeepPartial';
import type { AppStateMessages } from './ChatMessagesState';
import type { HumanAgentSlice } from './HumanAgentState';
import type { InputSlice } from './InputState';
import type { PersistedState } from './PersistedState';

/**
 * The config conversation code reads: the shared config, plus the prebuilt-chat
 * fields it still reads and the SDK's `humanAgentState`. The prebuilt chat
 * stores its whole `ChatUIConfig` here, so each field has `ChatUIConfig`'s
 * type, except `humanAgentState`, which only the SDK sets.
 * `conversationConfig.fixture.ts` checks it. Internal.
 */
interface ConversationConfig extends Omit<
  ChatConfig<ChatUIInstance>,
  'messaging'
> {
  onError?: (data: ChatUIErrorData) => void;
  messaging?: ChatUIMessagingConfig;
  serviceDesk?: ServiceDeskConfig;
  humanAgentState?: ChatSDKConfig['humanAgentState'];
  locale?: string;
  strings?: DeepPartial<LanguagePack>;
  assistantName?: string;
  upload?: ChatUIUploadConfig;
  homescreen?: HomeScreenConfig;
  persistedState?: PersistedStateConfig;
  lifecycle?: ChatUILifecycleConfig;

  /** The prompt-line flags the conversation's selectors read. */
  promptLine?: {
    isOn?: boolean;
    isDisabled?: boolean;
    showStopStreamingButton?: boolean;
  };
}

/**
 * The conversation's view of the `config` slice. The prebuilt chat stores its
 * whole `ChatUIConfig` there; conversation code reads only these fields. The
 * values the prebuilt chat derives from its config live in its view partition.
 */
interface ConversationAppConfig {
  public: ConversationConfig;
}

/** The conversation's half of {@link PersistedState}. */
type ConversationPersistedState = Pick<
  PersistedState,
  'hasSentNonWelcomeMessage' | 'humanAgentState'
>;

/**
 * The conversation partition: the chat's one store without its view part.
 * Conversation code sees only this.
 */
interface ConversationState extends AppStateMessages {
  /** Current conversation operation phase. */
  conversationStatus: ConversationStatus;

  /** The frozen error behind a `conversationStatus` of `error`, else `null`. */
  conversationError: Readonly<ErrorData> | null;

  /**
   * Whether we have hydrated Carbon AI Chat. This means we have loaded session history if it exists as well as the
   * welcome node (if appropriate).
   */
  isHydrated: boolean;

  /**
   * Indicates if a restart is currently in progress.
   */
  isRestarting: boolean;

  /**
   * The state of the input area when the user is interacting with an assistant (not a human agent).
   */
  assistantInputState: InputSlice;

  /**
   * The external configuration for the chat widget that includes the public config provided by the host page as well
   * as the remote config provided by the tooling.
   */
  config: ConversationAppConfig;

  /**
   * The active language pack: the `enLanguagePack` defaults merged with any host-provided `strings` overrides. Kept in
   * its own top-level slice (rather than under `config`) so that changing a string updates only language-pack
   * consumers and never churns the rest of the config tree. Updated via `setAppStateValue("languagePack", ...)`.
   */
  languagePack: LanguagePack;

  /**
   * The locale the date library formats times with. It changes only once a new locale's data has loaded, so
   * components that show times re-render with the new format instead of the old one.
   */
  loadedLocale: string;

  /**
   * Volatile UI state related to the current human agent session. This is not persisted and is reset on reload.
   */
  humanAgentState: HumanAgentSlice;

  /**
   * The conversation's half of the saved session: the agent connection, and whether a message was sent. The view
   * partition saves the rest.
   */
  persistedToBrowserStorage: ConversationPersistedState;
}

export type {
  ConversationAppConfig,
  ConversationConfig,
  ConversationPersistedState,
  ConversationState,
};
