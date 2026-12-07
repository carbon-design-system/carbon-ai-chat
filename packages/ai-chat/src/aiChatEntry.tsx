/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * @packageDocumentation
 * @module Carbon AI Chat types
 * @showCategories
 *
 * All external exports. This file exports types as well as the React components.
 * To use the web components, directly import them.
 */

// Export types and utilities without importing web components
export { PageObjectId, type TestId } from './testing/PageObjectId.js';

export { type ViewState, ViewType } from './types/instance/apiTypes.js';

export {
  type CustomPanelConfigOptions,
  type DefaultCustomPanelConfigOptions,
  type WorkspaceCustomPanelConfigOptions,
  type CustomPanelInstance,
  PanelType,
  type CustomPanels,
  type CustomPanelOpenOptions,
} from './types/instance/apiTypes.js';

export type {
  ChangeFunction,
  ChatInstance,
  IncreaseOrDecrease,
  SendOptions,
} from './types/instance/ChatInstance.js';
export type {
  ChatSDKEventType,
  ChatSDKHandlers,
  ChatSDKInstance,
} from './types/instance/ChatSDKInstance.js';
export type {
  ChatSDKMessageItem,
  ChatSDKPendingUpload,
  ChatSDKState,
  ChatSDKStateAccess,
} from './types/instance/ChatSDKState.js';
export type { ChatInstanceInput } from './types/instance/ChatInstanceInput.js';
export type { ChatInstanceServiceDeskActions } from './types/instance/ChatInstanceServiceDeskActions.js';
export type {
  EventBusHandler,
  EventHandlers,
  TypeAndHandler,
} from './types/instance/EventHandlers.js';
export type { FileUploadCapabilities } from './types/instance/FileUploadCapabilities.js';
export type {
  PublicInputState,
  PublicCustomPanelsState,
  PublicHistoryPanelState,
  PublicDefaultCustomPanelState,
  PublicChatHumanAgentState,
  PublicChatState,
  ConversationStatus,
  PublicWorkspaceCustomPanelState,
} from './types/instance/PublicChatState.js';
export {
  WriteableElementName,
  type WriteableElements,
} from './types/instance/WriteableElements.js';
export type { AutoScrollOptions } from './types/utilities/HasDoAutoScroll.js';
export { LayoutCustomProperties } from './types/config/LayoutCustomProperties.js';

export { CornersType } from './types/config/CornersType.js';
export type {
  PerCornerConfig,
  ResolvedCornerConfig,
} from './types/config/CornersType.js';
export type { loadAllLazyDeps } from './testing/helpers.js';

export {
  type BusEvent,
  type BusEventHumanAgentAreAnyAgentsOnline,
  type BusEventHumanAgentEndChat,
  type BusEventHumanAgentPreEndChat,
  type BusEventHumanAgentPreReceive,
  type BusEventHumanAgentPreSend,
  type BusEventHumanAgentPreStartChat,
  type BusEventHumanAgentReceive,
  type BusEventHumanAgentSend,
  type BusEventChatReady,
  type BusEventChunkUserDefinedResponse,
  type BusEventClosePanelButtonClicked,
  type BusEventCustomFooterSlot,
  type BusEventCustomRequestFooterSlot,
  type BusEventCustomPanelClose,
  type BusEventCustomPanelOpen,
  type BusEventCustomPanelPreClose,
  type BusEventCustomPanelPreOpen,
  type BusEventWorkspaceClose,
  type BusEventWorkspaceOpen,
  type BusEventWorkspacePreClose,
  type BusEventWorkspacePreOpen,
  type BusEventFeedback,
  type BusEventHeaderMenuClick,
  type BusEventHistoryBegin,
  type BusEventHistoryEnd,
  type BusEventHistoryPanelNewChat,
  type BusEventHistoryPanelPreOpen,
  type BusEventMessageItemCustom,
  type BusEventPreReceive,
  type BusEventPreReset,
  type BusEventPreSend,
  type BusEventReceive,
  type BusEventReset,
  type BusEventSend,
  type BusEventStateChange,
  BusEventType,
  type BusEventUserDefinedResponse,
  type BusEventViewChange,
  type BusEventViewPreChange,
  FeedbackInteractionType,
  HeaderMenuClickType,
  MessageSendSource,
  ViewChangeReason,
} from './types/events/eventBusTypes.js';

export type {
  CatastrophicErrorPanelState,
  PersistedState,
} from './types/state/AppState.js';

export { readCarbonChatSession } from './globals/utils/readCarbonChatSession.js';

export type { PersistedHumanAgentState } from './types/state/PersistedHumanAgentState.js';

export type {
  PersistableState,
  PersistedStateConfig,
} from './types/config/PersistedStateConfig.js';

export type {
  HomeScreenConfig,
  HomeScreenStarterButton,
  HomeScreenStarterButtons,
  HomeScreenState,
} from './types/config/HomeScreenConfig.js';

export {
  CancellationReason,
  type ChatInstanceMessaging,
  type CustomSendMessageOptions,
  MessageState,
  type UpsertMessageUpdater,
} from './types/config/MessagingConfig.js';
export type {
  ChatSDKInstanceMessaging,
  FailTurnOptions,
} from './types/config/ChatSDKInstanceMessaging.js';

export type { PublicConfig } from './types/config/PublicConfig.js';
export type { ChatSDKConfig } from './types/config/ChatSDKConfig.js';
export type { ChatSDKConfigMessaging } from './types/config/ChatSDKConfigMessaging.js';
export type { ChatSDKErrorData } from './types/config/ChatSDKErrorData.js';
export type { ChatSDKPersistedStateConfig } from './types/config/ChatSDKPersistedStateConfig.js';
export type { ChatSDKServiceDeskConfig } from './types/config/ChatSDKServiceDeskConfig.js';
export type { ChatSDKUploadConfig } from './types/config/ChatSDKUploadConfig.js';
export type { ChatSDKLifecycleConfig } from './types/config/ChatSDKLifecycleConfig.js';
export { CarbonTheme } from './types/config/CarbonTheme.js';
export type { DisclaimerPublicConfig } from './types/config/DisclaimerConfig.js';
export {
  type CustomMenuOption,
  type HeaderConfig,
  MinimizeButtonIconType,
  type ToolbarAction,
} from './types/config/HeaderConfig.js';
export type { HistoryConfig } from './types/config/HistoryConfig.js';
export type {
  InputConfig,
  BaseSuggestionConfig,
  TriggerSuggestionConfig,
  AutocompleteConfig,
  StartersConfig,
  SuggestionItem,
  CustomListProps,
} from './types/config/InputConfig.js';
export {
  enLanguagePack,
  type LanguagePack,
} from './types/config/LanguagePack.js';
export type { LayoutConfig } from './types/config/LayoutConfig.js';
export { type OnErrorData, OnErrorType } from './types/config/ErrorConfig.js';
export type { PublicConfigMessaging } from './types/config/PublicConfigMessaging.js';
export type { UploadConfig } from './types/config/UploadConfig.js';
export type { LifecycleConfig } from './types/config/LifecycleConfig.js';

export type {
  ChatShortcutConfig,
  KeyboardShortcuts,
} from './types/config/ShortcutConfig.js';

// Carbon Tiptap extension factories and JSONContent / light-DOM helpers.
// Local re-declarations live in `./types/utilities/inputUtils` so we own the
// JSDoc + `@category` placement; see [src/types/AGENTS.md](./types/AGENTS.md)
// for the cross-package re-export rule. Raw `@tiptap/core` types (`Editor`,
// `Extension`, `JSONContent`, `Node`, ...) are not re-exported — import those
// from `@tiptap/core` directly. The Carbon suggestion-config types are
// exported from `./types/config/InputConfig` alongside `InputConfig`.
export type {
  BuildCarbonExtensionsConfig,
  ExcludedTrigger,
  RenderInLightDomArgs,
  RenderInLightDomResult,
  RenderTokenChipArgs,
  TokenChipAttrs,
} from './types/utilities/inputUtils.js';

export {
  carbonMention,
  carbonCommand,
  carbonAutocomplete,
  carbonStarterTrigger,
  buildCarbonExtensions,
  setHostOriginMeta,
  removeNodesByType,
  mapNodes,
  findNodesByType,
  getRawText,
  textToDoc,
  renderTokenChip,
  renderInLightDom,
} from './types/utilities/inputUtils.js';

export type { DeepPartial } from './types/utilities/DeepPartial.js';
export type { default as ObjectMap } from './types/utilities/ObjectMap.js';

export {
  type AdditionalDataToAgent,
  type AgentAvailability,
  HumanAgentsOnlineStatus,
  type ConnectingErrorInfo,
  type DisconnectedErrorInfo,
  type EndChatInfo,
  ErrorType,
  FileStatusValue,
  type FileUpload,
  ScreenShareState,
  type ServiceDesk,
  type ServiceDeskCallback,
  type ServiceDeskCapabilities,
  type ServiceDeskErrorInfo,
  type ServiceDeskFactoryParameters,
  type ServiceDeskPublicConfig,
  type StartChatOptions,
  type UserMessageErrorInfo,
} from './types/config/ServiceDeskConfig.js';

export {
  type BaseGenericItem,
  type MessageResponseOptions,
  type MessageResponseHistory,
  type MessageRequestHistory,
  type ResponseUserProfile,
  type RequestUserProfile,
  type AudioItem,
  type BaseMessageInput,
  type ButtonItem,
  ButtonItemKind,
  ButtonItemType,
  type CardItem,
  type CarouselItem,
  type Chunk,
  type CompleteItemChunk,
  type ConnectToHumanAgentItem,
  type ConnectToHumanAgentItemTransferInfo,
  type ConversationalSearchItem,
  type ConversationalSearchItemCitation,
  type DateItem,
  type EventInput,
  type EventInputData,
  type FinalResponseChunk,
  type GenericItem,
  type GenericItemCustomFooterSlotOptions,
  type GenericItemMessageFeedbackCategories,
  type GridItem,
  type HorizontalCellAlignment,
  type IFrameItem,
  IFrameItemDisplayOption,
  type ImageItem,
  type InlineErrorItem,
  type ItemStreamingMetadata,
  type MediaItem,
  type MediaItemDimensions,
  type MediaSubtitleTrack,
  type MediaTranscript,
  type MediaFileAccessibility,
  type MessageInput,
  MessageInputType,
  type MessageItemPanelInfo,
  type MessageOutput,
  type MessageRequest,
  type MessageResponse,
  MessageResponseTypes,
  type OptionItem,
  OptionItemPreference,
  SelectionDisplay,
  type PartialItemChunk,
  type PartialItemChunkWithId,
  type PauseItem,
  type PreviewCardItem,
  type StreamChunk,
  type TextItem,
  type UserDefinedItem,
  type VerticalCellAlignment,
  type VideoItem,
  WidthOptions,
  type WithBodyAndFooter,
  type WithWidthOptions,
  type SingleOption,
  HumanAgentMessageType,
  type ChainOfThoughtStep,
  ChainOfThoughtStepStatus,
  CHAT_BUTTON_KIND,
  CHAT_BUTTON_SIZE,
  type ReasoningSteps,
  type ReasoningStep,
  ReasoningStepOpenState,
  type GenericItemMessageFeedbackOptions,
  type GenericItemMessageOptions,
  type Message,
  type PartialOrCompleteItemChunk,
  type PartialResponse,
  type MessageHistoryFeedback,
  type SearchResult,
  UserType,
  type StructuredData,
  type StructuredField,
  type StructuredFieldType,
  type InlineFile,
  type ExternalFileReference,
  type FileFieldValue,
} from './types/messaging/Messages.js';

export type {
  SystemMessageItem,
  SystemMessageVariant,
} from './types/messaging/Messages.js';

export type { HistoryItem } from './types/messaging/History.js';

export { MessageErrorState } from './types/messaging/LocalMessageItem.js';

export type {
  LauncherCallToActionConfig,
  LauncherConfig,
} from './types/config/LauncherConfig.js';

export type { CdsAiChatContainerAttributes } from './web-components/cds-aichat-container/cds-aichat-container.js';

export type { CdsAiChatCustomElementAttributes } from './web-components/cds-aichat-custom-element/types.js';

export type {
  ChatContainerPropsMarkdown,
  CustomMarkdownRenderers,
  MarkdownCustomRendererMountDetail,
  MarkdownCustomRenderers,
  MarkdownPluginFallbackMountDetail,
  MarkdownPluginHostMountDetail,
  MarkdownPluginHostMountDetailInput,
  MarkdownRendererChecklist,
  MarkdownRendererChecklistItemArgs,
  MarkdownRendererChecklistToggleArgs,
  MarkdownRendererCodeBlockArgs,
  MarkdownRendererCodeBlockData,
  MarkdownRendererImageArgs,
  MarkdownRendererImageResult,
  MarkdownRendererLinkArgs,
  MarkdownRendererLinkResult,
  MarkdownRendererTableArgs,
  MarkdownRendererTableData,
  RenderCustomMessageFooter,
  RenderCustomMessageFooterState,
  RenderCustomRequestFooter,
  RenderCustomRequestFooterState,
  RenderUserDefinedResponse,
  RenderUserDefinedState,
  RenderWriteableElementResponse,
  TableCellData,
  TokenTree,
  WCCustomMarkdownRenderers,
  WCMarkdown,
  WCRenderCustomMessageFooter,
  WCRenderCustomRequestFooter,
  WCRenderUserDefinedResponse,
  RenderUserDefinedInputNode,
  RenderUserDefinedInputNodeState,
  WCRenderUserDefinedInputNode,
} from './types/component/ChatContainer.js';

export type {
  MarkdownItPlugin,
  PublicConfigMarkdown,
} from './types/config/PublicConfig.js';

export {
  ChatContainer,
  type ChatContainerProps,
} from './react/ChatContainer.js';

export {
  ChatCustomElement,
  type ChatCustomElementProps,
} from './react/ChatCustomElement.js';
