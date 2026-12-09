/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createComponent } from '@lit/react';
import React from 'react';
import { CdsAiChatChatHeader } from '../components/aichat-shell/index.js';
import { transformReactIconToCarbonIcon } from './utils/iconTransform.js';
import type { ToolbarAction } from './toolbar.js';

export interface ChatHeaderProps extends Omit<
  React.ComponentPropsWithoutRef<typeof BaseChatHeader>,
  'actions'
> {
  /** Actions may use Carbon icons or React icon components. */
  actions?: ToolbarAction[];
}

/** The concrete header element, including requestFocus(). */
export type ChatHeaderHandle = CdsAiChatChatHeader;

// Base chat header component from @lit/react
const BaseChatHeader = createComponent({
  tagName: CdsAiChatChatHeader.is,
  elementClass: CdsAiChatChatHeader,
  react: React,
});

/**
 * ChatHeader component with automatic icon transformation support.
 *
 * Accepts action icons as either CarbonIcon objects or React icon components from @carbon/icons-react.
 * React icons are automatically transformed to the CarbonIcon format expected by the web component.
 */
const ChatHeader = React.forwardRef<CdsAiChatChatHeader, ChatHeaderProps>(
  (props, ref) => {
    const { actions, ...restProps } = props;

    // Transform action icons if actions are provided
    const transformedActions = React.useMemo(() => {
      if (!actions) {
        return [];
      }

      return actions.map((action: ToolbarAction) => ({
        ...action,
        icon: action.icon
          ? transformReactIconToCarbonIcon(action.icon, 16)
          : undefined,
      }));
    }, [actions]);

    return (
      <BaseChatHeader ref={ref} actions={transformedActions} {...restProps} />
    );
  }
);

ChatHeader.displayName = 'ChatHeader';

export default ChatHeader;
