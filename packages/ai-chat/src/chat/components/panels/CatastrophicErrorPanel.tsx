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
import { MarkdownWithDefaults } from '../helpers/MarkdownWithDefaults/MarkdownWithDefaults.js';
import { PanelBodyContentAdapter } from './PanelBodyContentAdapter.js';
import {
  ErrorBody,
  type CatastrophicErrorPanelProps,
} from './native/ErrorBody.js';
import {
  isSamePanelContent,
  type PanelBodyContentDetail,
  type PanelBodyContentReadyEvent,
} from './native/panelBodyContent.js';
import { useChatMountStateInstance } from '../../hooks/useChatMountState.js';
import { consoleError } from '../../../sdk/utils/miscUtils.js';

const nativeErrorBodyEvents = { onPanelContentReady: 'panel-content-ready' };

const NativeErrorBody = createComponent({
  tagName: ErrorBody.is,
  elementClass: ErrorBody,
  react: React,
  events: nativeErrorBodyEvents,
});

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
