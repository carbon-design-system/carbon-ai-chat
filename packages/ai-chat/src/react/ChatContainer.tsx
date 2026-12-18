/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { type HTMLAttributes } from 'react';

import { ChatContainer as CdsAiChatContainer } from '../web-components/cds-aichat-container/register.js';
import { ChatContainerProps } from '../types/component/ChatContainer.js';
import { isBrowser } from '../sdk/utils/browserUtils.js';
import { useChatHostElement } from './useChatHostElement.js';

/**
 * The ChatContainer renders the chat through the `cds-aichat-container` web component, keeping the React app in the
 * host application's React tree.
 *
 * @deprecated Use {@link Chat}, and apply the float layout classes yourself, as
 * [Floating layout](../../docs/Layout.md#floating-layout) shows. 2.x keeps this component working.
 * @category React
 */
function ChatContainer(
  props: ChatContainerProps &
    Omit<HTMLAttributes<HTMLElement>, keyof ChatContainerProps>
) {
  const { domProps, hostRef, app } = useChatHostElement(
    props,
    CdsAiChatContainer
  );

  // If we are in SSR mode, just short circuit here. This prevents all of our window.* and document.* stuff from trying
  // to run and erroring out.
  if (!isBrowser()) {
    return null;
  }

  return (
    <>
      {React.createElement(CdsAiChatContainer.is, {
        ...domProps,
        ref: hostRef,
      })}
      {app}
    </>
  );
}

export { ChatContainer, type ChatContainerProps };
