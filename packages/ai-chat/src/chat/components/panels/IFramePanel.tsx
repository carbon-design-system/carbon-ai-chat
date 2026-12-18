/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createComponent, type EventName } from '@lit/react';
import InlineError from '@carbon/ai-chat-components/es/react/inline-error.js';
import { useSelector } from '../../hooks/useSelector.js';
import type { AppState } from '../../../types/state/AppState.js';
import { MarkdownWithDefaults } from '../helpers/MarkdownWithDefaults/MarkdownWithDefaults.js';
import IFrameBody, { type IFramePanelMessage } from './native/IFrameBody.js';
import { PanelBodyContentAdapter } from './PanelBodyContentAdapter.js';
import type {
  PanelBodyContentDetail,
  PanelBodyContentReadyEvent,
} from './native/panelBodyContent.js';

interface IFramePanelProps {
  messageItem?: IFramePanelMessage;
}

const nativeIFrameBodyEvents = {
  onPanelContentReady:
    'panel-content-ready' as EventName<PanelBodyContentReadyEvent>,
};

const NativeIFrameBody = createComponent({
  tagName: IFrameBody.is,
  elementClass: IFrameBody,
  react: React,
  events: nativeIFrameBodyEvents,
});

const IFramePanel = ({ messageItem }: IFramePanelProps) => {
  const [content, setContent] = useState<PanelBodyContentDetail>();
  const iconLabel = useSelector(
    (state: AppState) => state.languagePack.errors_iconLabel
  );
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const onContentReady = useCallback((event: PanelBodyContentReadyEvent) => {
    if (active.current) {
      const next = event.detail ?? undefined;
      setContent((previous) =>
        previous?.target === next?.target && previous?.text === next?.text
          ? previous
          : next
      );
    }
  }, []);
  return (
    <>
      <NativeIFrameBody
        messageItem={messageItem}
        onPanelContentReady={onContentReady}
      />
      {content && (
        <PanelBodyContentAdapter target={content.target}>
          <InlineError iconLabel={iconLabel}>
            <MarkdownWithDefaults removeHTML text={content.text} />
          </InlineError>
        </PanelBodyContentAdapter>
      )}
    </>
  );
};

export default IFramePanel;
