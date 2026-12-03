/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The default panel options take
 * `hidePanelHeader`, so a host opens a header-free panel without the 1.x options type. This is the
 * migration guide's "after" snippet.
 */

import type {
  ChatInstance,
  DefaultCustomPanelConfigOptions,
} from '../../../src/aiChatEntry';

export function openOrderForm(instance: ChatInstance) {
  const options: DefaultCustomPanelConfigOptions = {
    hidePanelHeader: true,
    title: 'Order form',
  };
  return instance.customPanels?.getPanel().open(options);
}
