/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  // The instance the chat hands to onAfterRender.
  ChatInstance,

  /* Config the host passes in. */
  PublicConfig, // trailing note
  type PublicChatState,
} from '@carbon/ai-chat';

// A comment that names ChatInstance stays as written.
export function setup(
  instance: ChatInstance,

  config: PublicConfig,
): PublicChatState {
  return instance.getState();
}

export function Chat({ config }: { config: PublicConfig }) {
  return (
    // The container reads the config on every render.
    <ChatContainer {...config} />
  );
}
