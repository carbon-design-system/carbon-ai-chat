/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createComponent } from '@lit/react';
import { withWebComponentBridge } from '@carbon/ai-chat-components/es/react/utils/withWebComponentBridge.js';
import { MarkdownWithDefaults } from '../helpers/MarkdownWithDefaults/MarkdownWithDefaults';
import { PanelBodyContentAdapter } from './PanelBodyContentAdapter';
import {
  ErrorBody,
  type CatastrophicErrorPanelProps,
} from './native/ErrorBody';
import {
  isSamePanelContent,
  type PanelBodyContentDetail,
  type PanelBodyContentReadyEvent,
} from './native/panelBodyContent';
import { useChatMountStateInstance } from '../../hooks/useChatMountState';
import { consoleError } from '../../../sdk/utils/miscUtils';

const nativeErrorBodyEvents = { onPanelContentReady: 'panel-content-ready' };

// The bridge sets the view's properties in DOM shims, where @lit/react's node
// build passes them only to server rendering.
const NativeErrorBody = withWebComponentBridge(
  createComponent({
    tagName: 'cds-aichat-error-body',
    elementClass: ErrorBody,
    react: React,
    events: nativeErrorBodyEvents,
  }),
  { events: nativeErrorBodyEvents }
);

/**
 * How long startup waits for the native body's first report before it lets
 * `onAfterRender` run anyway. The body reports within a few microtasks of
 * connecting; this only bounds a body that never upgrades or never renders.
 */
const INITIAL_REPORT_LIMIT_MS = 5000;

function CatastrophicErrorPanel({
  title,
  ...props
}: CatastrophicErrorPanelProps) {
  const viewState = useChatMountStateInstance();
  const releaseInitialCommit = useRef<() => void>(undefined);
  // `undefined` until the native body first reports. `null` is a report of
  // no content. The startup hold below waits for any report, so check
  // `content !== undefined`, never `!content`.
  const [content, setContent] = useState<PanelBodyContentDetail | null>();
  const bodyRef = useRef<ErrorBody>(null);
  useLayoutEffect(() => {
    const release = viewState.holdInitialReactCommit();
    const limit = setTimeout(() => {
      consoleError(
        `The error panel body did not report its content within ${INITIAL_REPORT_LIMIT_MS}ms. Startup continues without it.`
      );
      release();
    }, INITIAL_REPORT_LIMIT_MS);
    const releaseOnce = () => {
      clearTimeout(limit);
      release();
    };
    releaseInitialCommit.current = releaseOnce;
    return releaseOnce;
  }, [viewState]);
  useEffect(() => {
    if (content !== undefined) {
      releaseInitialCommit.current?.();
    }
  }, [content]);
  useEffect(() => {
    if (content) {
      void bodyRef.current?.refreshDescription();
    }
  }, [content]);
  const onPanelContentReady = useCallback(
    (event: PanelBodyContentReadyEvent) => {
      const next = event.detail;
      setContent((current) =>
        current !== undefined && isSamePanelContent(current, next)
          ? current
          : next
      );
    },
    []
  );

  return (
    <>
      <NativeErrorBody
        {...props}
        ref={bodyRef}
        panelTitle={title}
        onPanelContentReady={onPanelContentReady}
      />
      {content && (
        <PanelBodyContentAdapter target={content.target}>
          <MarkdownWithDefaults text={content.text} highlight />
        </PanelBodyContentAdapter>
      )}
    </>
  );
}

export default CatastrophicErrorPanel;
