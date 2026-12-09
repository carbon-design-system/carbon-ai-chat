/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  // The instance the chat hands to onAfterRender.
  ChatUIInstance,

  /* Config the host passes in. */
  ChatUIConfig, // trailing note
  type ChatUIState,
} from '@carbon/ai-chat';

// A comment that names ChatInstance stays as written.
export function setup(
  instance: ChatUIInstance,

  config: ChatUIConfig,
): ChatUIState {
  return instance.getState();
}

export function Chat({ config }: { config: ChatUIConfig }) {
  return (
    // The container reads the config on every render.
    <ChatContainer {...config} />
  );
}
