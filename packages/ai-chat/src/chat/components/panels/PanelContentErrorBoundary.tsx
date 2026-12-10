/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { type ReactNode } from 'react';
import type { OnErrorData } from '../../../types/config/ErrorConfig.js';
import { createDidCatchErrorData } from '../../../sdk/utils/miscUtils.js';
import InlineError from '@carbon/ai-chat-components/es/react/inline-error.js';
import { MarkdownWithDefaults } from '../helpers/MarkdownWithDefaults/MarkdownWithDefaults.js';

interface PanelContentErrorBoundaryProps {
  children: ReactNode;

  /**
   * The text to show in place of the content that failed.
   */
  errorText: string;

  /**
   * The accessible label for the error icon.
   */
  iconLabel: string;

  /**
   * Draws the error inside the body's wrapper elements, so it gets the body's padding.
   */
  isBody?: boolean;

  /**
   * Called once when the content fails, with the render error to report.
   */
  onError: (errorData: OnErrorData) => void;
}

interface PanelContentErrorBoundaryState {
  didError: boolean;
}

/**
 * Keeps a render failure in a panel's body or footer inside the panel: it shows an inline error in place of the
 * content, while the panel header and the rest of the chat keep working. Key it by the panel's item, so that
 * reopening the panel tries again.
 */
export class PanelContentErrorBoundary extends React.Component<
  PanelContentErrorBoundaryProps,
  PanelContentErrorBoundaryState
> {
  state: PanelContentErrorBoundaryState = { didError: false };

  static getDerivedStateFromError(): PanelContentErrorBoundaryState {
    return { didError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.props.onError(
      createDidCatchErrorData('ResponsePanel', error, errorInfo)
    );
  }

  render() {
    if (!this.state.didError) {
      return this.props.children;
    }
    const error = (
      <InlineError iconLabel={this.props.iconLabel}>
        <MarkdownWithDefaults removeHTML text={this.props.errorText} />
      </InlineError>
    );
    if (!this.props.isBody) {
      return error;
    }
    return (
      <div className="cds-aichat--body-message-components">
        <div className="cds-aichat--body-message-components__message-wrapper">
          {error}
        </div>
      </div>
    );
  }
}
