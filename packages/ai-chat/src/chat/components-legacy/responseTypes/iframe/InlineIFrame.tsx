/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useCallback, useState, useLayoutEffect, useRef } from 'react';

import { useAriaAnnouncer } from '../../../hooks/useAriaAnnouncer.js';
import { useSelector } from '../../../hooks/useSelector.js';
import {
  applyDynamicStyles,
  clearDynamicStyles,
} from '../../../utils/cspStyleUtils.js';
import { getMediaDimensions } from '../../../../sdk/utils/messageUtils.js';
import { getResponsiveElementPaddingValue } from '../../../../sdk/utils/miscUtils.js';
import InlineError from '@carbon/ai-chat-components/es/react/inline-error.js';
import { MarkdownWithDefaults } from '../../../components/helpers/MarkdownWithDefaults/MarkdownWithDefaults.js';
import { IFrameComponent } from './IFrameComponent.js';
import { IFrameItem } from '../../../../types/messaging/Messages.js';
import { AppState } from '../../../../types/state/AppState.js';

interface InlineIframeProps {
  /**
   * The iframe response type item.
   */
  messageItem: IFrameItem;
}

/**
 * This component renders an inline iframe for iframe response types using the chat display "inline" option.
 */
function InlineIFrame({ messageItem }: InlineIframeProps) {
  const ariaAnnouncer = useAriaAnnouncer();
  const errors_iframeSource = useSelector(
    (state: AppState) => state.languagePack.errors_iframeSource
  );
  const errors_iconLabel = useSelector(
    (state: AppState) => state.languagePack.errors_iconLabel
  );
  const [isError, setIsError] = useState(false);
  const { source, title } = messageItem;
  const baseHeight = getMediaDimensions(messageItem)?.base_height;
  const paddingTop = getResponsiveElementPaddingValue(baseHeight);
  const iframeTitle = title || source;

  const iframeRef = useRef<HTMLDivElement>(null);

  // set padding-top style dynamically
  useLayoutEffect(() => {
    const node = iframeRef.current;
    if (!node || !paddingTop) {
      return undefined;
    }
    applyDynamicStyles(node, 'iframe-padding', {
      'padding-block-start': paddingTop,
    });
    return () => clearDynamicStyles(node, 'iframe-padding');
  }, [paddingTop]);

  /**
   * Render an error message and announce it when the iframe component times out.
   */
  const onTimeoutOverride = useCallback(() => {
    setIsError(true);
    ariaAnnouncer(errors_iframeSource);
  }, [ariaAnnouncer, errors_iframeSource]);

  if (isError) {
    return (
      <InlineError iconLabel={errors_iconLabel}>
        <MarkdownWithDefaults removeHTML text={errors_iframeSource} />
      </InlineError>
    );
  }

  return (
    <div className="cds-aichat--inline-i-frame" ref={iframeRef}>
      <IFrameComponent
        source={source}
        title={iframeTitle}
        onTimeoutOverride={onTimeoutOverride}
      />
    </div>
  );
}

export { InlineIFrame };
