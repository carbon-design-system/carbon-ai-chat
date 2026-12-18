/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { humanAgentDisplayStateOf } from '../../sdk/store/selectors';
import type { PublicConfig } from '../../types/config/PublicConfig';
import type { PublicChatState } from '../../types/instance/PublicChatState';
import type { ViewPartitionState } from '../../types/state/ViewPartitionState';

/** The view's visibility override, set by `updateInputFieldVisibility`. */
type VisibilityOverride = Pick<ViewPartitionState, 'inputFieldVisible'>;

/**
 * Whether the input goes to a human agent: one is connecting or connected, and
 * the conversation isn't suspended.
 */
function isInputToHumanAgent(state: PublicChatState): boolean {
  return humanAgentDisplayStateOf(state.humanAgent).isConnectingOrConnected;
}

/**
 * Whether the input is disabled: `input.isDisabled`, except while the input
 * goes to a human agent, which has no disabled setting.
 */
function inputIsDisabled(config: PublicConfig, toHumanAgent: boolean): boolean {
  return !toHumanAgent && Boolean(config.input?.isDisabled);
}

/**
 * Whether the built-in input field shows. The override wins over
 * `input.isVisible`, and both apply only to the assistant's input; the input
 * to a human agent always shows.
 */
function inputFieldVisible(
  view: VisibilityOverride,
  config: PublicConfig,
  toHumanAgent: boolean
): boolean {
  return toHumanAgent
    ? true
    : (view.inputFieldVisible ?? config.input?.isVisible ?? true);
}

/**
 * Whether a host's custom prompt line shows. It follows the same override and
 * `input.isVisible` as the built-in field, except that while the input goes to
 * a human agent it follows `input.isVisible` alone.
 */
function customPromptLineVisible(
  view: VisibilityOverride,
  config: PublicConfig,
  toHumanAgent: boolean
): boolean {
  const configured = config.input?.isVisible ?? true;
  return toHumanAgent ? configured : (view.inputFieldVisible ?? configured);
}

export {
  customPromptLineVisible,
  inputFieldVisible,
  inputIsDisabled,
  isInputToHumanAgent,
};
