/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. Panels render one way in 2.0.0, so the
 * panel options no longer take an AI gradient flag. Both kinds of panel keep their frame option.
 */

import {
  type DefaultCustomPanelConfigOptions,
  type MessageItemPanelInfo,
} from '../../../src/aiChatEntry';

export const customPanelOptions: DefaultCustomPanelConfigOptions = {
  showFrame: true,
};

export const customPanelWithGradient: DefaultCustomPanelConfigOptions = {
  // @ts-expect-error The custom panel AI gradient option is removed.
  aiEnabled: true,
};

export const responsePanelInfo: MessageItemPanelInfo = {
  show_frame: false,
};

export const responsePanelWithGradient: MessageItemPanelInfo = {
  // @ts-expect-error The show-panel button's AI gradient option is removed.
  ai_enabled: true,
};
