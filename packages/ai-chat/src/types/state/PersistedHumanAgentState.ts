/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ResponseUserProfile } from '../messaging/Messages.js';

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
   * The profile of the last human agent to join the chat. It's `null` when no agent is in the chat: before one joins,
   * after the agent leaves, and after the chat ends.
   */
  responseUserProfile?: ResponseUserProfile | null;

  /** Cache of known agent profiles by ID. */
  responseUserProfiles: Record<string, ResponseUserProfile>;

  /** Arbitrary state saved by the service desk. */
  serviceDeskState?: unknown;
}

export type { PersistedHumanAgentState };
