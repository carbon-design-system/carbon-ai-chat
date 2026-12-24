/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ResponseUserProfile } from '../messaging/Messages';

/**
 * The subset of HumanAgentState that is persisted to browser storage.
 *
 * @category Instance
 * @category SDK
 */
interface PersistedHumanAgentState {
  /** Indicates that the user is connected to a human agent. */
  isConnected: boolean;

  /** Indicates if the human agent conversation is currently suspended. */
  isSuspended: boolean;

  /**
   * The profile of the last human agent to join the chat, or of the agent the service desk names when it starts a
   * transfer. It's `null` when no agent is in the chat: before one joins, after the agent leaves, and after the chat
   * ends, including when a transfer fails to connect.
   */
  responseUserProfile?: ResponseUserProfile | null;

  /**
   * `true` while the service desk moves the conversation to another agent: from
   * {@link ServiceDeskCallback.beginTransferToAnotherAgent} until the next agent joins or the conversation with the
   * agent ends. When the desk names the next agent, {@link PersistedHumanAgentState.responseUserProfile} is that agent
   * from the start. It stays `true` if the current agent leaves first. It's saved with the connection, so a
   * conversation restored during a transfer reads `true` until the desk reports the next agent joining. To call off a
   * transfer, the service desk calls {@link ServiceDeskCallback.agentJoined} with the current agent, and the prebuilt
   * chat shows that agent's join note again.
   *
   * The chat always saves it. It's optional here so that a connection saved without it can still be restored, which
   * reads as no transfer. In live state, {@link PublicChatHumanAgentState} requires it.
   */
  isTransferring?: boolean;

  /** Cache of known agent profiles by ID. */
  responseUserProfiles: Record<string, ResponseUserProfile>;

  /** Arbitrary state saved by the service desk. */
  serviceDeskState?: unknown;
}

export type { PersistedHumanAgentState };
