/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The legacy custom panel options
 * type, its close, back, and restart fields, and the panel's `hostElement` are gone. The default
 * panel options still compile.
 */

import {
  type ChatInstance,
  // @ts-expect-error The legacy options type is no longer exported.
  type CustomPanelConfigOptions,
} from '../../../src/aiChatEntry';

export type LegacyOptions = CustomPanelConfigOptions;

export function openWithRemovedFields(instance: ChatInstance) {
  const panel = instance.customPanels?.getPanel();
  return Promise.all([
    panel?.open({ title: 'Kept', showChatHeader: true }),
    // @ts-expect-error hideCloseButton is gone.
    panel?.open({ hideCloseButton: true }),
    // @ts-expect-error onClickClose is gone.
    panel?.open({ onClickClose: () => undefined }),
    // @ts-expect-error onClickRestart is gone.
    panel?.open({ onClickRestart: () => undefined }),
    // @ts-expect-error onClickBack is gone.
    panel?.open({ onClickBack: () => undefined }),
    // @ts-expect-error disableDefaultCloseAction is gone.
    panel?.open({ disableDefaultCloseAction: true }),
  ]);
}

export function readHostElement(instance: ChatInstance) {
  // @ts-expect-error hostElement is gone; write into the panel's writeable element.
  return instance.customPanels?.getPanel().hostElement;
}
