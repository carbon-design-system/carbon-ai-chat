/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// ─── Barrel re-exports ───────────────────────────────────────────────────────
// For the prebuilt chat. Conversation code and public types import each
// module directly, because `AppState` below reaches view code.

export type { AppStateMessages } from './ChatMessagesState.js';
export type { InputState } from './InputState.js';
/** @internal */
export type { PendingUpload } from './InputState.js';
export type { HumanAgentDisplayState } from './HumanAgentState.js';
export type { PersistedState } from './PersistedState.js'; // public — @category Instance
export { ChatWidthBreakpoint } from './ChatWidthBreakpoint.js'; // enum (runtime value)
export type { CatastrophicErrorPanelState } from './panels/CatastrophicErrorPanelState.js'; // public — @category Instance

// Pass-throughs that real code imports via state/AppState — kept verbatim:
export type { ViewState } from '../instance/apiTypes.js';
export { ViewType } from '../instance/apiTypes.js'; // enum (runtime value)
export type { FileUpload } from '../config/ServiceDeskConfig.js';

// ─── Local imports (used only for the type defined below) ───────────────────
import type { AppConfig } from './AppConfig.js';
import type { ConversationState } from './ConversationState.js';
import type { ViewPartitionState } from './ViewPartitionState.js';

export type {
  ConversationPersistedState,
  ConversationState,
} from './ConversationState.js';

// ─── AppState ────────────────────────────────────────────────────────────────

/**
 * The prebuilt chat's whole store: the conversation partition, with the whole
 * `AppConfig` it stores in `config`, plus the view partition under `view`. Only
 * the prebuilt chat sees this type. Conversation code imports the modules this
 * file re-exports, never this file, because the whole config reaches view code.
 */
type AppState = Omit<ConversationState, 'config'> & {
  config: AppConfig;
  view: ViewPartitionState;
};

export type { AppState };
