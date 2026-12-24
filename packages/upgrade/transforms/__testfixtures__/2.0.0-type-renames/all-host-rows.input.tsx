/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatInstance } from '@carbon/ai-chat';
import type { ChatInstanceMessaging } from '@carbon/ai-chat';
import type { ChatInstanceInput } from '@carbon/ai-chat';
import type { ChatInstanceServiceDeskActions } from '@carbon/ai-chat';
import type { PublicConfig } from '@carbon/ai-chat';
import type { PublicConfigMessaging } from '@carbon/ai-chat';
import type { UploadConfig } from '@carbon/ai-chat';
import type { LifecycleConfig } from '@carbon/ai-chat';
import type { OnErrorData } from '@carbon/ai-chat';
import type { ServiceDeskPublicConfig } from '@carbon/ai-chat';
import type { DisclaimerPublicConfig } from '@carbon/ai-chat';
import type { PublicConfigMarkdown } from '@carbon/ai-chat';
import type { PublicChatState } from '@carbon/ai-chat';
import type { PublicChatHumanAgentState } from '@carbon/ai-chat';
import type { PublicInputState } from '@carbon/ai-chat';
import type { PublicHistoryPanelState } from '@carbon/ai-chat';
import type { PublicCustomPanelsState } from '@carbon/ai-chat';
import type { PublicDefaultCustomPanelState } from '@carbon/ai-chat';
import type { PublicWorkspaceCustomPanelState } from '@carbon/ai-chat';
import type { DefaultCustomPanelConfigOptions } from '@carbon/ai-chat';
import type { WorkspaceCustomPanelConfigOptions } from '@carbon/ai-chat';
import type { ChatContainerPropsMarkdown } from '@carbon/ai-chat';
import { PageObjectId } from '@carbon/ai-chat';
import type { PartialItemChunkWithId } from '@carbon/ai-chat';
import type { EventHandlers } from '@carbon/ai-chat';
import type { TypeAndHandler } from '@carbon/ai-chat';
import { ErrorType } from '@carbon/ai-chat';
import { OnErrorType } from '@carbon/ai-chat';
import type { InputConfig } from '@carbon/ai-chat';
import type { RenderCustomMessageFooter } from '@carbon/ai-chat';
import type { RenderCustomMessageFooterState } from '@carbon/ai-chat';
import type { WCRenderCustomMessageFooter } from '@carbon/ai-chat';
import type { HomeScreenStarterButtons } from '@carbon/ai-chat';
import type { CustomPanels } from '@carbon/ai-chat';
import type { ServiceDeskFactoryParameters } from '@carbon/ai-chat';

export type Uses = [
  ChatInstance,
  ChatInstanceMessaging,
  ChatInstanceInput,
  ChatInstanceServiceDeskActions,
  PublicConfig,
  PublicConfigMessaging,
  UploadConfig,
  LifecycleConfig,
  OnErrorData,
  ServiceDeskPublicConfig,
  DisclaimerPublicConfig,
  PublicConfigMarkdown,
  PublicChatState,
  PublicChatHumanAgentState,
  PublicInputState,
  PublicHistoryPanelState,
  PublicCustomPanelsState,
  PublicDefaultCustomPanelState,
  PublicWorkspaceCustomPanelState,
  DefaultCustomPanelConfigOptions,
  WorkspaceCustomPanelConfigOptions,
  ChatContainerPropsMarkdown,
  PageObjectId,
  PartialItemChunkWithId,
  EventHandlers,
  TypeAndHandler,
  ErrorType,
  OnErrorType,
  InputConfig,
  RenderCustomMessageFooter,
  RenderCustomMessageFooterState,
  WCRenderCustomMessageFooter,
  HomeScreenStarterButtons,
  CustomPanels,
  ServiceDeskFactoryParameters,
];

export const members = [
  PageObjectId.MAIN_PANEL,
  ErrorType.CONNECTING,
  OnErrorType.RENDER,
];
