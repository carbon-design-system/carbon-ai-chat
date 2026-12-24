/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ConversationState } from '../../types/state/ConversationState';
import { HumanAgentDisplayState } from '../../types/state/HumanAgentState';
import { InputState, PendingUploadStatus } from '../../types/state/InputState';
import { LanguagePack } from '../../types/config/LanguagePack';

const getAssistantInputState = (
  state: Pick<ConversationState, 'assistantInputState'>
) => state.assistantInputState;
const getHumanAgentInputState = (
  state: Pick<ConversationState, 'humanAgentState'>
) => state.humanAgentState.inputState;
const getHumanAgentState = (
  state: Pick<ConversationState, 'humanAgentState'>
) => state.humanAgentState;
const getPersistedHumanAgent = (
  state: Pick<ConversationState, 'persistedToBrowserStorage'>
) => state.persistedToBrowserStorage.humanAgentState;

/**
 * Structural input for `selectHumanAgentDisplayState`. Declared as a `Pick` so
 * components that hold a narrowed ConversationState slice (e.g. `MessagesComponent`'s
 * injected props bag) can call the selector without a wide `as ConversationState` cast.
 */
type HumanAgentDisplayStateInput = Pick<
  ConversationState,
  'humanAgentState' | 'persistedToBrowserStorage'
>;

/**
 * The agent fields the display state depends on, named as `state.humanAgent` names them in
 * public state, so the interface can pass that object in.
 */
interface HumanAgentDisplayInput {
  isConnected: boolean;
  isSuspended: boolean;
  isConnecting: boolean;
  isReconnecting?: boolean;
  isTyping?: boolean;
}

/**
 * Compute the display state for the agent.
 */
function selectHumanAgentDisplayState(
  state: HumanAgentDisplayStateInput
): HumanAgentDisplayState {
  const humanAgentState = getHumanAgentState(state);
  const persisted = getPersistedHumanAgent(state);
  return humanAgentDisplayStateOf({
    isConnected: persisted.isConnected,
    isSuspended: persisted.isSuspended,
    isConnecting: humanAgentState.isConnecting,
    isReconnecting: humanAgentState.isReconnecting,
    isTyping: humanAgentState.isHumanAgentTyping,
  });
}

/**
 * Compute the display state for the agent from its connection fields. A missing optional field
 * reads as `false`; the chat always sets them.
 */
function humanAgentDisplayStateOf(
  agent: HumanAgentDisplayInput
): HumanAgentDisplayState {
  if (agent.isSuspended) {
    return {
      isConnectingOrConnected: false,
      disableInput: false,
      isHumanAgentTyping: false,
      inputPlaceholderKey: null,
    };
  }

  const { isConnecting, isConnected } = agent;
  const isReconnecting = Boolean(agent.isReconnecting);
  const isHumanAgentTyping = Boolean(agent.isTyping);

  let inputPlaceholderKey: keyof LanguagePack;
  if (isConnecting) {
    inputPlaceholderKey = 'agent_inputPlaceholderConnecting';
  } else if (isReconnecting) {
    inputPlaceholderKey = 'agent_inputPlaceholderReconnecting';
  } else {
    inputPlaceholderKey = null;
  }

  return {
    isHumanAgentTyping,
    isConnectingOrConnected: isConnecting || isConnected,
    disableInput: isConnecting || isReconnecting,
    inputPlaceholderKey,
  };
}

/**
 * Is the chat currently routed to a human agent?
 */
function selectIsInputToHumanAgent(state: ConversationState): boolean {
  return selectHumanAgentDisplayState(state).isConnectingOrConnected;
}

/**
 * Pick either the agent's input slice or the bot's.
 */
function selectInputState(state: ConversationState) {
  return selectIsInputToHumanAgent(state)
    ? getHumanAgentInputState(state)
    : getAssistantInputState(state);
}

/**
 * Whether any file attached to the active input is still transferring. A send
 * is refused for this window, so both the send guard and the public
 * `hasInFlightUploads` state read this one predicate.
 */
function selectHasInFlightUpload(state: ConversationState): boolean {
  return selectInputState(state).pendingUploads.some(
    (upload) => upload.status === PendingUploadStatus.UPLOADING
  );
}

/**
 * Effective read-only state of the active input. The input slices hold a
 * runtime override (`boolean | null`); when it is `null` the value is derived
 * from config. For the assistant input the baseline is
 * {@link PublicConfig.isReadonly}; the human-agent input has no config baseline
 * (it is driven entirely by the service-desk flow).
 */
function selectInputIsReadonly(state: ConversationState): boolean {
  if (selectIsInputToHumanAgent(state)) {
    return Boolean(getHumanAgentInputState(state).isReadonly);
  }
  const override = getAssistantInputState(state).isReadonly;
  return override != null ? override : Boolean(state.config.public.isReadonly);
}

/**
 * Effective disabled state (editor + send button) of the active input. The
 * assistant input reads `PublicConfig.input.isDisabled` directly; the
 * human-agent input has no isDisabled concept.
 */
function selectInputIsDisabled(state: ConversationState): boolean {
  if (selectIsInputToHumanAgent(state)) {
    return false;
  }
  return Boolean(state.config.public.input?.isDisabled);
}

/**
 * Effective visibility of the active input field. For the assistant input the
 * config baseline is `PublicConfig.input.isVisible`; a non-null override (the
 * deprecated `instance.updateInputFieldVisibility`, or the human-agent flow on
 * its own slice) wins. Defaults to visible when nothing specifies otherwise.
 */
function selectInputFieldVisible(state: ConversationState): boolean {
  if (selectIsInputToHumanAgent(state)) {
    const override = getHumanAgentInputState(state).fieldVisible;
    return override != null ? override : true;
  }
  const override = getAssistantInputState(state).fieldVisible;
  if (override != null) {
    return override;
  }
  const configured = state.config.public.input?.isVisible;
  return configured != null ? configured : true;
}

/**
 * Effective visibility of the stop-streaming button. The chat shows it for a
 * cancellable stream or a pending send; for the assistant input,
 * `PublicConfig.input.showStopStreamingButton` also shows it. The two combine
 * with OR, so the chat hiding its own button at the end of a stream never
 * hides a button the host asked for. The human-agent input has no config
 * baseline.
 */
function selectStopStreamingButtonVisible(state: ConversationState): boolean {
  const { isVisible } = selectInputState(state).stopStreamingButtonState;
  if (selectIsInputToHumanAgent(state)) {
    return isVisible;
  }
  return (
    isVisible || Boolean(state.config.public.input?.showStopStreamingButton)
  );
}

type InputUploadAndStreamingFields = Pick<
  InputState,
  | 'allowFileUploads'
  | 'allowedFileUploadTypes'
  | 'allowMultipleFileUploads'
  | 'maxFileSizeBytes'
  | 'maxFiles'
  | 'files'
  | 'pendingUploads'
  | 'stopStreamingButtonState'
>;

/**
 * The file-upload and stop-streaming-button fields of the active input slice.
 * Returns a fresh object each call, so use with `shallowEqual` so subscribers
 * only re-render when one of these specific fields changes — avoids
 * re-rendering on `rawValue` / `displayValue` updates (every keystroke).
 */
function selectInputUploadAndStreamingFields(
  state: ConversationState
): InputUploadAndStreamingFields {
  const slice = selectInputState(state);
  return {
    allowFileUploads: slice.allowFileUploads,
    allowedFileUploadTypes: slice.allowedFileUploadTypes,
    allowMultipleFileUploads: slice.allowMultipleFileUploads,
    maxFileSizeBytes: slice.maxFileSizeBytes,
    maxFiles: slice.maxFiles,
    files: slice.files,
    pendingUploads: slice.pendingUploads,
    stopStreamingButtonState: slice.stopStreamingButtonState,
  };
}

/**
 * Determines if the currently open panel has a back button visible.
 * Returns true if any panel with a back button is open.
 */
/**
 * The active language pack (defaults + host `strings`). Lives in its own
 * top-level slice, so this is a direct read whose reference changes only when
 * the strings change — never on unrelated config updates. Read a single string
 * with `useSelector(s => s.languagePack.<key>)` to re-render only on that
 * string.
 */
function selectLanguagePack(
  state: Pick<ConversationState, 'languagePack'>
): LanguagePack {
  return state.languagePack;
}

/** The locale the date library formats times with, once its data has loaded. */
function selectLoadedLocale(
  state: Pick<ConversationState, 'loadedLocale'>
): string {
  return state.loadedLocale;
}

/** The response the turn in flight is filling, or `null` between turns. */
function selectActiveResponseID(
  state: Pick<ConversationState, 'assistantMessageState'>
): string | null {
  return state.assistantMessageState.activeResponseId ?? null;
}

export {
  humanAgentDisplayStateOf,
  selectActiveResponseID,
  selectIsInputToHumanAgent,
  selectInputState,
  selectInputIsReadonly,
  selectInputIsDisabled,
  selectInputFieldVisible,
  selectStopStreamingButtonVisible,
  selectInputUploadAndStreamingFields,
  selectLanguagePack,
  selectLoadedLocale,
  selectHasInFlightUpload,
};
