/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { WorkspaceCustomPanelConfigOptions } from './apiTypes';
import type { PersistedState } from '../state/PersistedState';
import type { StructuredData } from '../messaging/Messages';
import type { JSONContent } from '@tiptap/core';
import type {
  ChatSDKState,
  ConversationStatus,
  PublicChatHumanAgentState,
} from './ChatSDKState';

export type { ConversationStatus, PublicChatHumanAgentState };

/**
 * Public input state available through {@link ChatInstance.state}. Its values are immutable snapshots.
 *
 * @category Instance
 */
export interface PublicInputState {
  /**
   * Raw text currently queued in the input before being sent to customSendMessage.
   * In 1.x, the plain field joins paragraphs with one newline; the rich editor joins them with two.
   * Both use one newline for a hard break. The deprecated raw updater uses the one-newline projection in both editors.
   */
  rawValue: string;

  /**
   * Tiptap-native JSON projection of the editor doc. Updated on every doc
   * change: user typing, paste, trigger-driven mentions/commands, host-pushed
   * `updateContent` writes, and any host-dispatched transactions. Always
   * consistent with `rawValue` (both derive from the same underlying
   * document; no extra storage).
   *
   * Hosts persisting this value should serialize through `editor.getJSON()`
   * (canonical) rather than partial walks; the JSONContent shape is
   * governed by Tiptap's stability guarantees.
   */
  content: JSONContent;

  /**
   * Whether the input editor currently has focus. Mirrors the
   * `cds-aichat-input-focus` / `cds-aichat-input-blur` web component
   * events; for hosts that prefer DOM events or the live editor handle,
   * those remain available (`(await instance.input.getEditor()).isFocused`).
   *
   * Toggles in the same dispatch pass as the underlying focus event, so
   * subscribing via {@link BusEventType.STATE_CHANGE} fires once per
   * focus/blur transition.
   */
  focused: boolean;

  /**
   * A snapshot of the pending structured data currently queued in the input. This data will be merged
   * into the next outgoing {@link MessageRequest} when the user sends a message via the UI.
   */
  structuredData?: StructuredData;

  /**
   * `true` while one or more file uploads initiated via {@link UploadConfig.onFileUpload} are still
   * in progress.  The send button is disabled while this is `true`.
   *
   * @deprecated Read {@link ChatSDKState.hasInFlightUploads} on the root of the state instead. It
   * holds the same value. Version 2.0.0 removes this field.
   */
  hasInFlightUploads: boolean;
}

/**
 * Represents public state for default custom panel.
 *
 * @category Instance
 */
export interface PublicDefaultCustomPanelState {
  /**
   * Indicates if the default custom panel overlay is currently open. Another panel that covers it, such as the error
   * panel, doesn't change this.
   */
  isOpen: boolean;
}
/**
 * Represents public state for workspace custom panel.
 *
 * @category Instance
 */
export interface PublicWorkspaceCustomPanelState {
  /** Indicates if the workspace custom panel overlay is currently open. */
  isOpen: boolean;

  /**
   * The options the open workspace was opened with. Holds only the default `preferredLocation` while the workspace
   * is closed.
   */
  options: WorkspaceCustomPanelConfigOptions;

  /**
   * The ID of the workspace attached to this panel. Used to match with a given Preview Card.
   */
  workspaceID?: string;

  /**
   * Additional metadata associated with the workspace.
   */
  additionalData?: unknown;
}

/**
 * Represents public state for history panel.
 *
 * @category Instance
 */
export interface PublicHistoryPanelState {
  /**
   * Indicates if the history panel is currently open.
   *
   * If the history panel shows inside the chat ({@link PublicHistoryPanelState.isMobile} is `true`), another
   * panel that opens over it, such as the custom panel or the loading panel, only covers it. This stays `true`,
   * and the history panel shows again once that panel closes.
   */
  isOpen: boolean;

  /** Indicates if the history panel should open in chat panel. */
  isMobile: boolean;
}

/**
 * Represents public state for each supported custom panel variant.
 *
 * @category Instance
 */
export interface PublicCustomPanelsState {
  /** State for the default overlay-style custom panel. */
  default: PublicDefaultCustomPanelState;

  /**
   * State for the workspace custom panel.
   */
  workspace: PublicWorkspaceCustomPanelState;

  /**
   * State for the history panel.
   */
  history: PublicHistoryPanelState;
}

/**
 * Immutable public state returned by `state.get()` on {@link ChatInstance.state}. It extends
 * {@link ChatSDKState} with the state the prebuilt chat keeps for its views, input, and panels.
 *
 * @interface
 * @category Instance
 */
export type PublicChatState = Readonly<
  ChatSDKState &
    Omit<PersistedState, 'humanAgentState'> & {
      /**
       * Counter that indicates if a message is loading and a loading indicator should be displayed.
       * If "0" then we do not show loading indicator.
       */
      isMessageLoadingCounter: number;

      /**
       * Optional string to display next to the loading indicator.
       */
      isMessageLoadingText?: string;

      /**
       * Counter that indicates if the chat is hydrating and a full screen loading state should be displayed.
       *
       * @deprecated Read `status` as a {@link ConversationStatus} and check for `loading` to know when the chat itself is
       * hydrating. `status` doesn't follow {@link ChatInstance.updateIsChatLoadingCounter}, so if you drive that counter,
       * track its value yourself. Removed in 2.0.0.
       */
      isHydratingCounter: number;

      /**
       * State representing the main input surface.
       */
      input: PublicInputState;

      /**
       * State for any surfaced custom panels.
       */
      customPanels: PublicCustomPanelsState;

      /**
       * State for the workspace panel.
       */
      workspace: PublicWorkspaceCustomPanelState;

      /**
       * State for the history panel. The same value as `customPanels.history`.
       */
      history?: PublicHistoryPanelState;
    }
>;
