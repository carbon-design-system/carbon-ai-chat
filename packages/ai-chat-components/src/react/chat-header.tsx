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
import CdsAiChatChatHeader from '../components/chat-shell/src/chat-header.js';
import { withWebComponentBridge } from './utils/withWebComponentBridge.js';
import { transformReactIconToCarbonIcon } from '../globals/utils/iconTransform.js';
import type { ToolbarAction } from './toolbar.js';

export interface ChatHeaderProps {
  /** Array of actions that can overflow into a menu when space is limited. */
  actions?: ToolbarAction[];

  /** Enable overflow behavior for actions. */
  overflow?: boolean;

  /**
   * Optional header title text to display.
   *
   * @deprecated Removed in 2.0.0. Put the title and name in the `title` slot instead.
   */
  headerTitle?: string;

  /**
   * Optional name text to display after the title.
   *
   * @deprecated Removed in 2.0.0. Put the title and name in the `title` slot instead.
   */
  headerName?: string;

  /**
   * Type of navigation to display: 'back', 'overflow', or 'none'.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationType?: 'back' | 'overflow' | 'none';

  /**
   * Icon for the back button (CarbonIcon object).
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationBackIcon?: any;

  /**
   * Label/tooltip text for the back button.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationBackLabel?: string;

  /**
   * Click handler for the back button.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationBackOnClick?: () => void;

  /**
   * Array of overflow menu items with text and onClick handlers.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationOverflowItems?: Array<{
    text: string;
    onClick?: () => void;
    href?: string;
    target?: string;
    disabled?: boolean;
    /**
     * A `data-testid` attribute for the menu item, so tests can find it.
     *
     * @experimental
     * @deprecated In tests, select the menu item by its visible text instead.
     * Removed in a 2.x minor release.
     */
    testId?: string;
  }>;

  /**
   * Label/tooltip text for the overflow menu button.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationOverflowLabel?: string;

  /**
   * ARIA label for the overflow menu.
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationOverflowAriaLabel?: string;

  /**
   * Click handler for when the overflow menu button is clicked (menu opened).
   *
   * @deprecated Removed in 2.0.0. Put your navigation controls in the `navigation` slot instead.
   */
  navigationOverflowOnClick?: () => void;
}

/**
 * Extended interface that includes the imperative handle methods.
 * Use with React.useRef<ChatHeaderHandle>() to access focus management.
 *
 * @example
 * ```tsx
 * const headerRef = useRef<ChatHeaderHandle>(null);
 *
 * const handleFocusRequest = () => {
 *   const focused = headerRef.current?.requestFocus();
 *   if (!focused) {
 *     // Try focusing somewhere else, like the input field
 *     inputRef.current?.focus();
 *   }
 * };
 * ```
 */
export interface ChatHeaderHandle {
  /**
   * Requests focus on the best available focusable element within the component.
   * Returns true if focus was successfully set, false otherwise.
   *
   * Priority order:
   * 1. First enabled button in fixed-actions slot (usually close button)
   * 2. First enabled button in navigation slot (back button or overflow menu)
   * 3. First enabled action button from actions array
   * 4. Any other focusable element
   */
  requestFocus(): boolean;
}

// Base chat header component from @lit/react
const BaseChatHeader = withWebComponentBridge(
  createComponent({
    tagName: 'cds-aichat-chat-header',
    elementClass: CdsAiChatChatHeader,
    react: React,
  })
);

/**
 * ChatHeader component with automatic icon transformation support.
 *
 * Accepts navigation icons as either CarbonIcon objects or React icon components from @carbon/icons-react.
 * React icons are automatically transformed to the CarbonIcon format expected by the web component.
 */
const ChatHeader = React.forwardRef<any, any>((props, ref) => {
  const { navigationBackIcon, navigationOverflowIcon, actions, ...restProps } =
    props;

  // Transform navigation icons if they're React components
  const transformedNavigationBackIcon = React.useMemo(() => {
    return navigationBackIcon
      ? transformReactIconToCarbonIcon(navigationBackIcon, 16)
      : undefined;
  }, [navigationBackIcon]);

  const transformedNavigationOverflowIcon = React.useMemo(() => {
    return navigationOverflowIcon
      ? transformReactIconToCarbonIcon(navigationOverflowIcon, 16)
      : undefined;
  }, [navigationOverflowIcon]);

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
    <BaseChatHeader
      ref={ref}
      navigationBackIcon={transformedNavigationBackIcon}
      navigationOverflowIcon={transformedNavigationOverflowIcon}
      actions={transformedActions}
      {...restProps}
    />
  );
});

ChatHeader.displayName = 'ChatHeader';

export default ChatHeader;
