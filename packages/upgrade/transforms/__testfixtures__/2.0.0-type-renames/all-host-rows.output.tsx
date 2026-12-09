/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatUIInstance } from '@carbon/ai-chat';
import type { ChatUIInstanceMessaging } from '@carbon/ai-chat';
import type { ChatUIInstanceInput } from '@carbon/ai-chat';
import type { ChatInstanceServiceDesk } from '@carbon/ai-chat';
import type { ChatUIConfig } from '@carbon/ai-chat';
import type { ChatUIMessagingConfig } from '@carbon/ai-chat';
import type { ChatUIUploadConfig } from '@carbon/ai-chat';
import type { ChatUILifecycleConfig } from '@carbon/ai-chat';
import type { ChatUIErrorData } from '@carbon/ai-chat';
import type { ServiceDeskConfig } from '@carbon/ai-chat';
import type { DisclaimerConfig } from '@carbon/ai-chat';
import type { MarkdownConfig } from '@carbon/ai-chat';
import type { ChatUIState } from '@carbon/ai-chat';
import type { HumanAgentState } from '@carbon/ai-chat';
import type { InputState } from '@carbon/ai-chat';
import type { HistoryPanelState } from '@carbon/ai-chat';
import type { CustomPanelsState } from '@carbon/ai-chat';
import type { DefaultCustomPanelState } from '@carbon/ai-chat';
import type { WorkspaceCustomPanelState } from '@carbon/ai-chat';
import type { DefaultCustomPanelOpenOptions } from '@carbon/ai-chat';
import type { WorkspaceCustomPanelOpenOptions } from '@carbon/ai-chat';
import type { ChatContainerMarkdownProps } from '@carbon/ai-chat';
import { PageObjectID } from '@carbon/ai-chat';
import type { PartialItemChunkWithID } from '@carbon/ai-chat';
import type { EventBus } from '@carbon/ai-chat';
import type { EventBusSubscription } from '@carbon/ai-chat';
import { ServiceDeskErrorType } from '@carbon/ai-chat';
import { ErrorType } from '@carbon/ai-chat';
import type { PromptLineConfig } from '@carbon/ai-chat';
import type { RenderCustomResponseFooter } from '@carbon/ai-chat';
import type { RenderCustomResponseFooterState } from '@carbon/ai-chat';
import type { WCRenderCustomResponseFooter } from '@carbon/ai-chat';
import type { HomeScreenStartersConfig } from '@carbon/ai-chat';
import type { ChatUIInstanceCustomPanels } from '@carbon/ai-chat';
import type { ServiceDeskFactoryOptions } from '@carbon/ai-chat';

export type Uses = [
  ChatUIInstance,
  ChatUIInstanceMessaging,
  ChatUIInstanceInput,
  ChatInstanceServiceDesk,
  ChatUIConfig,
  ChatUIMessagingConfig,
  ChatUIUploadConfig,
  ChatUILifecycleConfig,
  ChatUIErrorData,
  ServiceDeskConfig,
  DisclaimerConfig,
  MarkdownConfig,
  ChatUIState,
  HumanAgentState,
  InputState,
  HistoryPanelState,
  CustomPanelsState,
  DefaultCustomPanelState,
  WorkspaceCustomPanelState,
  DefaultCustomPanelOpenOptions,
  WorkspaceCustomPanelOpenOptions,
  ChatContainerMarkdownProps,
  PageObjectID,
  PartialItemChunkWithID,
  EventBus,
  EventBusSubscription,
  ServiceDeskErrorType,
  ErrorType,
  PromptLineConfig,
  RenderCustomResponseFooter,
  RenderCustomResponseFooterState,
  WCRenderCustomResponseFooter,
  HomeScreenStartersConfig,
  ChatUIInstanceCustomPanels,
  ServiceDeskFactoryOptions,
];

export const members = [
  PageObjectID.MAIN_PANEL,
  ServiceDeskErrorType.CONNECTING,
  ErrorType.RENDER,
];
