/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { type HTMLAttributes, useCallback, useState } from 'react';

import { ChatElement } from '../web-components/cds-aichat/register.js';
import { REACT_HOST_ATTRIBUTE } from '../web-components/shared/react-renderer.js';
import type { ChatProps } from '../types/component/ChatContainer.js';
import type { BusEventViewChange } from '../types/events/eventBusTypes.js';
import { useChatHostElement } from './useChatHostElement.js';

/** The class the element's own styles size to 0x0. */
const HIDDEN_CLASS = 'cds-aichat--hidden';

/**
 * Renders the chat as a `cds-aichat` element in your React tree, with your
 * `className` and `id` on it. Size the element with your own CSS.
 *
 * Without an `onViewChange` prop, the element hides while the chat is closed.
 *
 * @example
 * ```tsx
 * <Chat className="my-chat" id="support" messaging={messaging} />
 * // Renders <cds-aichat class="my-chat" id="support">.
 * ```
 *
 * @category React
 */
function Chat(
  props: ChatProps & Omit<HTMLAttributes<HTMLElement>, keyof ChatProps>
) {
  const { className, id, onViewChange, ...rest } = props;
  const [hidden, setHidden] = useState(false);

  // React owns the element's class attribute, so the hidden class lives in
  // state: a class the element added itself would vanish on the next
  // `className` change. Passing a handler always also keeps the element's
  // own default handler from running.
  const defaultViewChangeHandler = useCallback((event: BusEventViewChange) => {
    setHidden(!event.newViewState.mainWindow);
  }, []);

  const { domProps, hostRef, app } = useChatHostElement(
    { ...rest, onViewChange: onViewChange || defaultViewChangeHandler },
    ChatElement
  );

  const classes = hidden
    ? [className, HIDDEN_CLASS].filter(Boolean).join(' ')
    : className;

  // The element renders on a server too, so the host's box exists before
  // hydration. The app mounts only in a browser. The marker, the same on both,
  // keeps server markup from booting before React hands over its renderer.
  return (
    <>
      {React.createElement(ChatElement.is, {
        ...domProps,
        [REACT_HOST_ATTRIBUTE]: '',
        class: classes || undefined,
        id,
        ref: hostRef,
      })}
      {app}
    </>
  );
}

export { Chat, type ChatProps };
