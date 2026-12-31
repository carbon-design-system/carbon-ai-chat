/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The headless SDK's entry. It's internal in 1.x: no package entry point
 * exports it.
 */

import type { ChatSDKConfig } from '../types/config/ChatSDKConfig';
import { createChatSDK as bootChatSDK } from './createChatSDK';
import type { ChatSDKHandle } from './handle';

/**
 * Starts a conversation with no interface. Takes no DOM element, touches no
 * DOM, and reads or writes no browser storage. Resolves once services are
 * built and history has loaded; rejects if either fails.
 *
 * A create on a namespace whose chat was released less than a grace window
 * ago resumes that conversation, with a new handle and this config applied as
 * a replacement. A create on a namespace whose chat another handle still
 * holds rejects. A missing namespace is a namespace like any other.
 *
 * The chat adds no human-agent status notes to the conversation, such as
 * "Agent joined" or "Chat ended", and no error text from the service desk.
 * It fires no `human_agent:pre:receive` or `human_agent:receive` event for
 * them either. The prebuilt chat adds all of them. Read these instead, where
 * agent fields are on `state.get().humanAgent`:
 *
 * | Note in the prebuilt chat | What a chat with no interface reads instead |
 * | --- | --- |
 * | An agent joined | `isConnected` turns `true`, and `responseUserProfile` is the agent. |
 * | Reload warning | Nothing. You know whether your service desk can reconnect and whether you save the agent state. |
 * | Transfer | `isTransferring` turns `true`. With a profile, `responseUserProfile` becomes the next agent in the same update. `isTransferring` turns `false` when the next agent joins or the chat ends. |
 * | A transfer that can't connect | `isConnected` and `isTransferring` turn `false`, `responseUserProfile` turns `null`, and `human_agent:endChat` fires, with no `human_agent:pre:endChat` before it. The conversation with the earlier agent ends too. `requestCancelled` is `false` if an agent had joined or the desk had named one. |
 * | The agent left | `responseUserProfile` turns `null`, and `isConnected` stays `true`. |
 * | The chat ended | `human_agent:endChat` fires with `endedByHumanAgent`, and `isConnected` turns `false`. An end the user asks for comes from your own `serviceDesk.endConversation()` call. |
 * | Ended after a failed reconnect | `isConnected` turns from `true` to `false` after the chat loads. `isReconnecting` turns `true` first only when the desk can reconnect. No `human_agent:endChat` fires. |
 * | The assistant returned | Nothing. What follows an end is up to you. |
 * | Screen share | Your `serviceDesk.onScreenShareRequest` callback, its `signal`, your answer, and `isScreenSharing`. With no callback, the chat declines and tells the desk. |
 * | Disconnected and reconnected | `state.get().isReadonly` is `true` while the desk reports a lost connection. If no agent has joined yet, the chat ends instead, as in "Can't connect", or as in "A transfer that can't connect" once the desk has named one. |
 * | Can't connect | `isConnecting` turns `false` without `isConnected`, and `human_agent:endChat` fires with `requestCancelled: true`. When the desk's `startChat` throws, `serviceDesk.startConversation()` rejects with that error; a connecting error the desk reports later, or a join timeout, doesn't reject it. When a `human_agent:pre:startChat` handler throws, `isConnecting` never turns `true` and `requestCancelled` is `false`. |
 * | No agent joined | The same as "Can't connect", once `serviceDesk.agentJoinTimeoutSeconds` passes. |
 * | The desk's own text: a connecting error's `messageToUser`, or a sent file's `errorMessage` | Nothing is added. Your desk wrote the text, so you have it. |
 */
export const createChatSDK: (
  config?: ChatSDKConfig
) => Promise<ChatSDKHandle> = (config) => bootChatSDK(config, { reuse: true });
export type { ChatSDKHandle } from './handle';
export type {
  ChatSDKEventType,
  ChatSDKHandlers,
  ChatSDKInstance,
} from '../types/instance/ChatSDKInstance';
export type {
  ChatState,
  ChatStateAccess,
  MessageItem,
  PendingUpload,
} from '../types/instance/ChatSDKState';
export type { ChatSDKConfig } from '../types/config/ChatSDKConfig';
export type { ChatSDKConfigMessaging } from '../types/config/ChatSDKConfigMessaging';
export type { ErrorData } from '../types/config/ChatSDKErrorData';
export type {
  ChatSDKInstanceMessaging,
  FailTurnOptions,
} from '../types/config/ChatSDKInstanceMessaging';
export type { ChatSDKPersistedStateConfig } from '../types/config/ChatSDKPersistedStateConfig';
export type { ChatSDKServiceDeskConfig } from '../types/config/ChatSDKServiceDeskConfig';
export type { ChatSDKUploadConfig } from '../types/config/ChatSDKUploadConfig';
export type { ChatSDKLifecycleConfig } from '../types/config/ChatSDKLifecycleConfig';
