/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { DeepPartial } from '../utilities/DeepPartial';

import {
  ResponseUserProfile,
  MessageRequest,
  MessageResponse,
} from '../messaging/Messages';
import type { ChatInstance } from '../instance/ChatInstance';
import type { ChatSDKServiceDeskConfig } from './ChatSDKServiceDeskConfig';
import type { FileUploadCapabilities } from '../instance/FileUploadCapabilities';

// Canonical declarations live in @carbon/ai-chat-components; local
// re-declarations here own the consumer-facing JSDoc + `@category` so
// TypeDoc reads them at the local site. See [../AGENTS.md](../AGENTS.md)
// for the cross-package re-export rule.
import {
  FileStatusValue as _FileStatusValue,
  type FileUpload as _FileUpload,
} from '@carbon/ai-chat-components/es/components/aichat-prompt-line/file-upload-types.js';

/**
 * Lifecycle status for a {@link FileUpload}. Values:
 * `EDIT` (selected but not yet sent), `UPLOADING` (transfer in progress),
 * `COMPLETE` (processing finished), `SUCCESS` (upload finished cleanly).
 *
 * @category Service desk
 * @category SDK
 */
export const FileStatusValue = _FileStatusValue;
export type FileStatusValue = _FileStatusValue;

/**
 * Represents a file the user has selected for upload, including its current
 * {@link FileStatusValue} and any error metadata.
 *
 * @category Service desk
 * @category SDK
 * @interface
 */
export type FileUpload = _FileUpload;

/**
 * The section of the public config that contains configuration options for service desk integrations.
 *
 * It has every service desk setting of a conversation with no interface except
 * `onScreenShareRequest`: the prebuilt chat always asks the user with its own consent modal.
 *
 * @category Service desk
 */
export interface ServiceDeskPublicConfig extends Omit<
  ChatSDKServiceDeskConfig,
  'onScreenShareRequest'
> {
  /**
   * The timeout value in seconds to use when determining agent availability. When a connect_to_agent response is
   * received, the system will ask the service desk if any agents are available. If no response is received within
   * the timeout window, the system will return "false" to indicate no agents are available. This value defaults to 5.
   */
  availabilityTimeoutSeconds?: number;

  /**
   * Indicates if Carbon AI Chat should auto-connect to an agent whenever it receives a connect_to_agent response and
   * agents are available. This essentially mimics the user clicking the "Request agent" button on the card. The
   * card is still displayed to the user.
   */
  skipConnectHumanAgentCard?: boolean;

  /**
   * The timeout value is seconds to use when waiting for an agent to join the chat after an agent has been
   * requested. If no agent joins after this time, the chat will be ended and an error message will be displayed to
   * the user. By default, there is no timeout.
   */
  agentJoinTimeoutSeconds?: number;

  /**
   * Indicates if Carbon AI Chat should automatically attempt to reconnect the user to a human agent when it is loaded. This
   * only works if the service desk integration being used supports reconnecting. This value defaults to true.
   *
   * If the chat doesn't reconnect (this is false, the desk has no {@link ServiceDesk#reconnect}, or reconnect
   * returns false or rejects), it ends the local agent session. This reload path fires no `human_agent:pre:endChat`
   * or `human_agent:endChat` events and makes no {@link ServiceDesk#endChat} call.
   */
  allowReconnect?: boolean;
}

/**
 * Represents the different states for the availability of a human agent from a service desk.
 *
 * @category Service desk
 * @category SDK
 */
export enum HumanAgentsOnlineStatus {
  /**
   * Indicates that agents are online.
   */
  ONLINE = 'online',

  /**
   * Indicates that no agents are online.
   */
  OFFLINE = 'offline',

  /**
   * Indicates that it is unknown whether any agents are available. This may be because the service desk being used
   * doesn't support the ability to determine this information.
   */
  UNKNOWN = 'unknown',
}

/**
 * The parameters that are passed to a service desk factory.
 *
 * @typeParam I The instance the factory receives. Defaults to {@link ChatInstance}; a factory on a
 * conversation with no interface receives that conversation, without the interface members.
 * @category Service desk
 * @category SDK
 */
export interface ServiceDeskFactoryParameters<I = ChatInstance> {
  /**
   * The callback used by the service desk to communicate with the widget.
   */
  callback: ServiceDeskCallback;

  /**
   * The instance of Carbon AI Chat.
   */
  instance: I;

  /**
   * Any state that was stored for the service desk. This value may be undefined if no state has been stored.
   */
  persistedState: unknown;
}

/**
 * This interface represents the operations that a service desk integration can call on Carbon AI Chat when it wants web
 * chat to do something. When a service desk integration instance is created, Carbon AI Chat will provide an
 * implementation of this interface to the integration for it to use.
 *
 * The status notes these methods describe, such as the agent-joined message, are the prebuilt chat's. A chat with
 * no interface updates its state and fires its events, but adds no note.
 *
 * @category Service desk
 * @category SDK
 */
export interface ServiceDeskCallback<TPersistedStateType = unknown> {
  /**
   * Updates Carbon AI Chat with the capabilities supported by the service desk. Some of these capabilities may support
   * being changed dynamically and can be updated at any time.
   *
   * @param capabilities The set of capabilities to update. Only properties that need to be changed need to be included.
   */
  updateCapabilities(capabilities: Partial<ServiceDeskCapabilities>): void;

  /**
   * Sends updated availability information to the chat widget for a user who is waiting to be connected to an
   * agent (e.g. the user is number 2 in line). This may be called at any point while waiting for the connection to
   * provide newer information.
   *
   * Note: Of the fields in the AgentAvailability object, only one of positionInQueue and estimatedWaitTime can be
   * rendered in the widget. If both fields are provided, estimatedWaitTime will take priority and the
   * positionInQueue field will be ignored.
   *
   * @param availability The availability information to display to the user.
   */
  updateAgentAvailability(availability: AgentAvailability): Promise<void>;

  /**
   * Informs the chat widget that an agent has joined the chat.
   */
  agentJoined(profile: ResponseUserProfile): Promise<void>;

  /**
   * Informs the chat widget that the agent has read all the messages that have been sent to the service desk.
   */
  agentReadMessages(): Promise<void>;

  /**
   * Tells the chat widget if an agent has started or stopped typing.
   *
   * @param isTyping If true, indicates that the agent is typing. False indicates the agent has stopped typing.
   */
  agentTyping(isTyping: boolean): Promise<void>;

  /**
   * Sends a message to the chat widget from an agent.
   *
   * Note: The text response type from the standard Watson API is supported in addition to the Carbon AI Chat specific
   * MessageResponseTypes.INLINE_ERROR response type.
   *
   * @param message The message to display to the user. Note, the ability to pass a string for the message was added in
   * Carbon AI Chat 6.7.0. Earlier versions of Carbon AI Chat will not work if you pass just a string.
   * @param agentID The ID of the agent who is sending the message. If this is not provided, then the ID of the last
   * agent who joined the conversation will be used.
   */
  sendMessageToUser(
    message: MessageResponse | string,
    agentID?: string
  ): Promise<void>;

  /**
   * Informs the chat widget that a transfer to another agent is in progress. The agent profile information is
   * optional if the service desk doesn't have the information available. This message simply tells the chat widget
   * that the transfer has started. The service desk should inform the widget when the transfer is complete by
   * sending a {@link agentJoined} message later.
   *
   * The chat sets {@link PersistedHumanAgentState.isTransferring} to `true` until the next agent joins or the
   * conversation with the agent ends. With a profile, that agent becomes
   * {@link PersistedHumanAgentState.responseUserProfile} in the same update. To call off a transfer, call
   * {@link agentJoined} with the current agent. In the prebuilt chat, that also shows the agent's join note again.
   *
   * If the transfer fails and leaves the user with no agent, call {@link setErrorStatus} with
   * {@link ErrorType.CONNECTING}. That ends the conversation with the agent, even if one had joined before the
   * transfer.
   */
  beginTransferToAnotherAgent(profile?: ResponseUserProfile): Promise<void>;

  /**
   * Informs the chat widget that the agent has left the conversation. This does not end the conversation itself.
   * The chat clears the agent's profile, and the prebuilt chat shows the user an agent-left status message. If the
   * user sends another message, it is up to the service desk to decide what to do with it.
   */
  agentLeftChat(): Promise<void>;

  /**
   * Informs the chat widget that the agent has ended the conversation.
   */
  agentEndedChat(): Promise<void>;

  /**
   * Sets the state of the given error type.
   *
   * @param errorInfo Details for the error whose state is being set.
   */
  setErrorStatus(errorInfo: ServiceDeskErrorInfo): Promise<void>;

  /**
   * Updates the status of a file upload. The upload may either be successful or an error may have occurred. The
   * location of a file upload may be in one of two places. The first occurs when the user has selected a file to be
   * uploaded but has not yet sent the file. In this case, the file appears inside the Carbon AI Chat input area. If an
   * error is indicated on the file, the error message will be displayed along with the file and the user must
   * remove the file from the input area before a message can be sent.
   *
   * The second occurs after the user has sent the file and the service desk has begun to upload the file. In this
   * case, the file no longer appears in the input area but appears as a sent message in the message list. If an
   * error occurs during this time, an icon will appear next to the message to indicate an error occurred, and the
   * prebuilt chat adds the error message to the message list.
   *
   * @param fileID The ID of the file upload to update.
   * @param isError Indicates that the upload has an error or failed to upload.
   * @param errorMessage An error message to display along with a file in error. Only the prebuilt chat shows it.
   */
  setFileUploadStatus(
    fileID: string,
    isError?: boolean,
    errorMessage?: string
  ): Promise<void>;

  /**
   * Requests that the user share their screen with the agent. This opens a panel where the user must
   * respond before continuing the conversation. This method returns a Promise that resolves when the user has
   * responded to the request or the request times out.
   *
   * @returns Returns a Promise that will resolve with the state the of the request. This Promise will reject if no
   * chat with an agent is currently running.
   */
  screenShareRequest(): Promise<ScreenShareState>;

  /**
   * Informs Carbon AI Chat that a screen sharing session has ended or been cancelled. This may occur while waiting for a
   * screen sharing request to be accepted or while screen sharing is in progress.
   */
  screenShareEnded(): Promise<void>;

  /**
   * Returns the persisted agent state from the store. This is the current state as updated by
   * {@link updatePersistedState}. The object returned here is frozen and may not be modified.
   */
  persistedState(): TPersistedStateType;

  /**
   * Allows the service desk to store state that may be retrieved when Carbon AI Chat is reloaded on a page. This information
   * is stored in browser session storage which has a total limit of 5MB per origin so the storage should be used
   * sparingly. Also, the value provided here must be JSON serializable.
   *
   * When Carbon AI Chat is reloaded, the data provided here will be returned to the service desk via the
   * ServiceDeskFactoryParameters.persistedState property. This data may also be retrieved by using the
   * {@link persistedState} method.
   *
   * In 2.0.0 this state survives a reload only when the host saves `humanAgentState` through
   * {@link PublicConfig.persistedState}.
   *
   * @param state The state to update.
   * @param mergeWithCurrent Indicates if the new state should be merged into the existing state. If false, then the
   * existing state will be fully replaced with the new state. Merging with existing state expects the state to be
   * an object. This argument is true by default.
   */
  updatePersistedState(
    state: DeepPartial<TPersistedStateType>,
    mergeWithCurrent?: boolean
  ): void;
}

/**
 * The set of capabilities and parameters that are supported by the service desk.
 *
 * @category Service desk
 * @category SDK
 */
export type ServiceDeskCapabilities = FileUploadCapabilities;

/**
 * The possible state changes for a screen sharing request.
 *
 * @category Service desk
 * @category SDK
 */
export enum ScreenShareState {
  /**
   * Indicates the screen sharing was accepted by the user.
   */
  ACCEPTED = 'accepted',

  /**
   * Indicates the screen sharing was declined by the user.
   */
  DECLINED = 'declined',

  /**
   * Indicates the screen sharing request was cancelled.
   */
  CANCELLED = 'cancelled',

  /**
   * Indicates that screen sharing has ended.
   */
  ENDED = 'ended',
}

/**
 * Information about the current availability of an agent while a user is waiting to be connected. If these are not set
 * the Carbon AI Chat will provide generic messaging letting the user know that a request for an agent has been sent.
 *
 * Note that only one of these fields will be used by Carbon AI Chat if more than one has been assigned a value. Priority
 * first goes to estimatedWaitTime, then positionInQueue, and then message.
 *
 * @category Service desk
 * @category SDK
 */
export interface AgentAvailability {
  /**
   * The current position of the user in a queue. E.g. "You are number 2 in line."
   */
  positionInQueue?: number;

  /**
   * The estimated wait time for the user in minutes. E.g. "Current wait time is 2 minutes."
   */
  estimatedWaitTime?: number;

  /**
   * A custom message to display to the user containing the updated status. This may contain markdown.
   */
  message?: string;
}

/**
 * The possible events that may have some form of error status.
 *
 * @category Service desk
 * @category SDK
 */
export enum ErrorType {
  /**
   * The service desk couldn't connect the user to an agent: before one joined, or during a transfer. It ends the
   * conversation with the agent, even if an agent had already joined. The chat doesn't call {@link ServiceDesk.endChat},
   * so the service desk must treat the chat as ended (or never started).
   */
  CONNECTING = 1,

  /**
   * This is used to indicate the state of errors that can happen any time during a chat where the service desk
   * implementation has lost a connection to the back-end. If this error occurs while the user is waiting for the
   * first agent to join, it will be treated as a {@link ErrorType.CONNECTING} error instead, even if a transfer has
   * already named an agent.
   */
  DISCONNECTED = 2,

  /**
   * This error is used to report when there was an error sending a message to the agent.
   */
  USER_MESSAGE = 3,
}

/**
 * This is the parent interface for the information passed to {@link ServiceDeskCallback#setErrorStatus}. It is used
 * as a discriminating union where the {@link #type} property is the discriminating value that determines which
 * child interface is to be used.
 *
 * @category Service desk
 */
interface BaseErrorInfo {
  /**
   * An optional value that will be logged to the console as an error.
   */
  logInfo?: unknown;
}

/**
 * The service desk couldn't connect the user to an agent: before one joined, or during a transfer. It ends the
 * conversation with the agent, even if an agent had already joined. The chat doesn't call {@link ServiceDesk.endChat},
 * so the service desk must treat the chat as ended (or never started).
 *
 * @category Service desk
 * @category SDK
 */
export interface ConnectingErrorInfo extends BaseErrorInfo {
  /**
   * The discriminating value for this type.
   */
  type: ErrorType.CONNECTING;

  /**
   * An optional message that the prebuilt chat displays to the user in the assistant view. If this value is not
   * provided, the prebuilt chat shows a default message instead. A chat with no interface adds neither.
   *
   * Note that support for this field was added in Carbon AI Chat 6.7.0. It will be ignored in earlier versions.
   */
  messageToUser?: string;
}

/**
 * This is used to indicate the state of errors that can happen any time during a chat where the service desk
 * implementation has lost a connection to the back-end. If this error occurs while the user is waiting for the
 * first agent to join, it will be treated as a {@link ErrorType.CONNECTING} error instead, even if a transfer has
 * already named an agent.
 *
 * @category Service desk
 * @category SDK
 */
export interface DisconnectedErrorInfo extends BaseErrorInfo {
  /**
   * The discriminating value for this type.
   */
  type: ErrorType.DISCONNECTED;

  /**
   * Indicates if the service desk has become disconnected. A value of true can be passed that will indicate that a
   * previous disconnection is over and the service desk is now connected again.
   */
  isDisconnected: boolean;
}

/**
 * This error is used to report when there was an error sending a message to the agent.
 *
 * @category Service desk
 * @category SDK
 */
export interface UserMessageErrorInfo extends BaseErrorInfo {
  /**
   * The discriminating value for this type.
   */
  type: ErrorType.USER_MESSAGE;

  /**
   * The ID of the message that is in error. Use the `messageID` the chat passed to
   * {@link ServiceDesk#sendMessageToAgent}, or the message's own `id`.
   */
  messageID: string;
}

/**
 * The type for the information passed to {@link ServiceDeskCallback#setErrorStatus}. It is a discriminating union
 * where the type property is the discriminating value that determines which child interface is to be used.
 *
 * @category Service desk
 * @category SDK
 */
export type ServiceDeskErrorInfo =
  ConnectingErrorInfo | DisconnectedErrorInfo | UserMessageErrorInfo;

/**
 * Additional options that may be passed to the service desk when a chat is started.
 *
 * @category Service desk
 * @category SDK
 */
export interface StartChatOptions<TPayloadType = unknown> {
  /**
   * Some arbitrary payload of data that was provided as part of the "human_agent:pre:startChat" event.
   */
  preStartChatPayload: TPayloadType;
}

/**
 * Additional info that may be provided when a chat is ended.
 *
 * @category Service desk
 * @category SDK
 */
export interface EndChatInfo<TPayloadType = unknown> {
  /**
   * Before a chat is ended, a {@link BusEventType.HUMAN_AGENT_PRE_END_CHAT} is fired. The payload value assigned to this
   * event by a listener is provided here.
   */
  preEndChatPayload: TPayloadType;

  /**
   * Indicates if the chat was ended by the agent (or by the service desk integration). If false, indicates the chat
   * was ended by the user or by Carbon AI Chat.
   */
  endedByHumanAgent: boolean;
}

/**
 * This is a set of additional data that may be included when the user sends a message to an agent.
 *
 * @category Service desk
 * @category SDK
 */
export interface AdditionalDataToAgent {
  /**
   * A set of files that user has selected to upload to an agent. This value may be undefined if there are no files
   * to upload.
   */
  filesToUpload?: FileUpload[];
}

/**
 * This is the public interface for a human agent service desk integration. This is the interface between the chat
 * widget and the implementation of the human agent interface with one of the various supported service desks.
 *
 * @category Service desk
 * @category SDK
 */
export interface ServiceDesk {
  /**
   * Returns a name for this service desk integration. This value should reflect the service desk that is being
   * integrated to (e.g. "genesys web messenger"). This information will be reported to IBM and may be used to gauge
   * interest in various service desks for the possibility of creating fully supported out-of-the-box implementations.
   *
   * This value is required for custom service desks and may have a maximum of 40 characters.
   */
  getName?: () => string;

  /**
   * Instructs the service desk to start a new chat. This will be called when a user requests to connect to an agent
   * and Carbon AI Chat initiates the process (typically when the user clicks the button on the "Connect to Agent" card).
   * It will make the appropriate calls to the service desk to start the chat and will make use of the callback to
   * inform Carbon AI Chat when an agent joins or messages are received.
   *
   * This may be called multiple times by Carbon AI Chat. If a user begins a chat with an agent, ends the chat and then
   * begins a new chat with an agent, this function will be called again.
   *
   * If the integration is unable to start a chat (such as if the service desk is down or no agents are available)
   * then this function should throw an error to let Carbon AI Chat know that the chat could not be started.
   *
   * The {@link areAnyAgentsOnline} function is called before this function is called and is called as soon as a
   * "connect_to_agent" message has been received from the assistant. This determines if the "Connect to Agent" card
   * should be displayed to the user or if the "no agents are available" message configured in the skill should be
   * shown instead.
   *
   * @param connectMessage The original server message response that caused the connection to an agent. It will
   * contain specific information to send to the service desk as part of the connection. This can include things
   * like a message to display to a human agent.
   * @param startChatOptions Additional configuration for startChat.
   * @returns Returns a Promise that resolves when the service desk has successfully started a new chat. This does
   * not necessarily mean that an agent has joined the conversation or has read any messages sent by the user.
   */
  startChat: (
    connectMessage: MessageResponse,
    startChatOptions: StartChatOptions
  ) => Promise<void>;

  /**
   * Tells the service desk to terminate the chat.
   *
   * @param info Additional info that may be provided as part of ending the chat.
   * @returns Returns a Promise that resolves when the service desk has successfully handled the call.
   */
  endChat: (info: EndChatInfo<unknown>) => Promise<void>;

  /**
   * Sends a message to the agent in the service desk. Note that the message text may be empty if the user has
   * selected files to upload and has not chosen to include a message to go along with the files.
   *
   * @param message The message from the user.
   * @param messageID The unique ID of the message assigned by the widget.
   * @param additionalData Additional data to include in the message to the agent.
   * @returns Returns a Promise that resolves when the service desk has successfully handled the call.
   */
  sendMessageToAgent: (
    message: MessageRequest,
    messageID: string,
    additionalData: AdditionalDataToAgent
  ) => Promise<void>;

  /**
   * Tells the service desk if a user has started or stopped typing.
   *
   * @param isTyping If true, indicates that the user is typing. False indicates the user has stopped typing.
   * @returns Returns a Promise that resolves when the service desk has successfully handled the call.
   * @since 5.1.1
   */
  userTyping?: (isTyping: boolean) => Promise<void>;

  /**
   * Informs the service desk that the user has read all the messages that have been sent by the service desk.
   *
   * @returns Returns a Promise that resolves when the service desk has successfully handled the call.
   */
  userReadMessages?: () => Promise<void>;

  /**
   * Checks if any agents are online and can connect to a user when they become available. This does not necessarily
   * mean that an agent is immediately available; when a chat is started, the user may still have to wait for an
   * agent to become available. The callback function {@link ServiceDeskCallback.updateAgentAvailability} is used to
   * give the user more up-to-date information while they are waiting for an agent to become available.
   *
   * @param connectMessage The message that contains the transfer_info object that may be used by the service desk,
   * so it can perform a more specific check.
   * @returns True if some agents are available or false if no agents are available. This may also return null which
   * means the availability status of agents is unknown or the service desk doesn't support this information.
   */
  areAnyAgentsOnline?: (
    connectMessage: MessageResponse
  ) => Promise<boolean | null>;

  /**
   * Indicates that the user has selected some files to be uploaded but that the user has not yet chosen to send
   * them to the agent. This method can use this as an opportunity to perform any early validation of the files in
   * order to display an error to the user. It should not actually upload the files at this point. If the user
   * chooses to send the files to the agent, they will be included later when {@link ServiceDesk#sendMessageToAgent} is called.
   *
   * This method may be called multiple times before a user sends the files.
   *
   * If there are errors in the files, this method should use {@link ServiceDeskCallback#setFileUploadStatus} to update
   * the status with an error message. The user will not be able to upload any files until any files in error are
   * removed.
   */
  filesSelectedForUpload?: (uploads: FileUpload[]) => void;

  /**
   * Tells the service desk that the user has requested to stop sharing their screen.
   */
  screenShareStop?: () => Promise<void>;

  /**
   * This will be called when the service desk is first initialized and it is determined that the user was previously
   * connected to an agent. This function should perform whatever steps are necessary to reconnect the user. Web chat
   * will assume the user is permitted to send messages and is connected to the same agent when this function resolves.
   * If it resolves false or rejects, the chat ends the local agent session; see {@link ServiceDeskPublicConfig.allowReconnect}.
   *
   * @returns true to indicate that the reconnect was successful.
   */
  reconnect?: () => Promise<boolean>;
}
